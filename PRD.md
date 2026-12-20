# PRD: mediateka-api

## Product

mediateka-api is a backend for a personal media list: a person keeps track of books, movies, series and games they plan to consume, are in the middle of, or have finished, and rates what they finished. It is a JSON REST API without a frontend; clients are any HTTP client (curl, a future web or mobile app). The project is at its start: there are no existing API clients, so the API contract may change.

Users: individuals with their own account. Each user sees and changes only their own list. There are no roles, admins or shared lists.

## Features

- **Accounts**: register with email and password (registering also logs in), log in, log out, see the current user. Sessions are cookie-based and last 7 days.
- **Media list**: create, read, update and delete media items. An item has a title, a type (`book`, `movie`, `series`, `game`), a status (`planned`, `in_progress`, `completed`), an optional rating and a completion date.
- **Listing**: the user's items, newest first, paginated, optionally filtered by status and by one or more types, and optionally sorted by rating.

## Business rules

Accounts:

1. Email is unique per account and case-insensitive (stored lowercased).
2. A password has at least 8 characters at registration.
3. A session lasts 7 days from login; it is not extended on use.
4. Login failure gives one message for an unknown email and a wrong password.

Media items:

5. A user can see, change and delete only their own items; another user's item behaves as if it does not exist.
6. Title is required, trimmed, 1–100 characters.
7. A new item starts as `planned` unless a status is given.
8. Rating is a whole number from 1 to 5 and is optional.
9. Rating is allowed only on a `completed` item. A completed item may have no rating.
10. Once a completed item has a rating, the rating can be replaced but not removed.
11. When an item becomes `completed`, the server sets the completion date to the current time. Clients cannot set or back-date it.
12. While an item stays `completed`, its completion date does not change.
13. When an item leaves `completed`, its rating and completion date are cleared. Completing it again sets a new date; no history of earlier completions is kept.
14. **Not yet implemented**: two items of the same user with the same title and the same type are not allowed. The same title with a different type is allowed (e.g. "Dune" as a book and as a movie). Today the code accepts duplicates.
15. **Not yet implemented**: an item's type cannot be changed after creation. Today `PATCH /media/:id` accepts `type`.

Listing:

16. Items are ordered newest first; a page holds 20 items by default and at most 100. The list can instead be sorted by rating, highest or lowest first (highest by default). Items without a rating come last in both directions; items with the same rating, and items without one, come newest first. The list can be filtered by one or more types; an item matches any of the given types and, when a status is also given, that status too. Page 1 always exists, even for an empty list; a page past the last one is a `404`.

## Out of scope for now

- Changing a password, deleting an account, logging out of all sessions.
- Login rate limiting or lockout; a maximum password length.

## Open questions

- Duplicate titles (rule 14): does the comparison ignore letter case, so that "Dune" and "dune" are duplicates?
- Listing: which other filters and sort orders are needed (title search, by completion date)?
- Statuses and types: is the current set final, or are more needed (e.g. `dropped`, `on_hold`, other media types)?
- Process: which tests and checks must pass before a change is handed over, and is test-first development required?
- Roadmap: the next features and tasks are not defined yet.
