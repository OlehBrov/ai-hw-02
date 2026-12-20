# Feature: Filter the media list by type

Status: in progress (see `ROADMAP.md`).

## Goal

A user can narrow their media list to one or more media types (`book`, `movie`, `series`, `game`), for example to see only books, or books and movies together. Without the filter, the list stays as it is today: every type. The task also settles what a page past the last one returns, for every list request.

## Behaviour

Done when:

1. `GET /media` without `type` returns items of every type, exactly as today.
2. `GET /media?type=book` returns only books.
3. Several types are given by repeating the parameter: `?type=book&type=movie` returns books and movies. An item matches when its type is any one of the given types.
4. A type value ignores letter case and surrounding spaces: `?type=Book`, `?type=BOOK` and `?type=%20book%20` are the same as `?type=book`.
5. A repeated type counts once, letter case and spaces aside: `?type=book&type=Book` returns the same items as `?type=book`.
6. The type filter combines with every other list parameter in one request:
   - with `status`, an item must match both: `?type=book&type=movie&status=completed` returns only completed books and movies;
   - with `sort` and `order`, the filtered items are sorted as described in `specs/sort-by-rating.md`;
   - with `page` and `perPage`, pages hold only filtered items, and `totalItems` and `totalPages` count only filtered items.
7. A filter that matches no item returns `200` on page 1 with an empty `items` list, `totalItems: 0` and `totalPages: 0`.
8. A request returns `400`, with the error under `type` in `errors`, when any one `type` value is not a media type in any letter case, including an empty value and a value of only spaces. The whole request fails, even when other `type` values are valid: `?type=book&type=comic`, `?type=book&type=` and `?type=book&type=%20` are all `400`.

   Unknown query parameters are still ignored.

9. A request for a page past the last one returns `404` with the message `"Page not found"`, like the other `404` responses of the API, with or without `type`: `page` greater than `totalPages`, except page 1, which always exists (item 7). For example, with 25 matching items and `perPage=20`, page 2 is `200` and page 3 is `404`.
10. The list response always has a `type` field beside `items`, `page`, `perPage`, `totalItems`, `totalPages`, `sort` and `order`:
    - with `type`: an array of the requested types in lower case, each once, in the order the request first gives them, even for a single type: `?type=Movie&type=book&type=movie` gives `"type": ["movie", "book"]`, `?type=book` gives `"type": ["book"]`;
    - without `type`: `"type": null`.
11. `docs/openapi.yaml` describes the `type` parameter (its values, that it may repeat and ignores letter case and surrounding spaces), how it combines with the other parameters, the `400` cases from item 8, the `404` for a page past the last one, and the `type` field of the response.
12. `PRD.md` records the feature:
    - the Listing feature and rule 16 say the list can be filtered by one or more types, and that a page past the last one is a `404`;
    - the open question about filters and sort orders no longer lists filtering by type; the other options in it stay open;
    - the open question about a page past the last one is removed.

## Edge cases

- All four types in one request return the same items as no `type` at all, but the response says `"type": ["book", "movie", "series", "game"]` (in the request's order), not `null`.
- `?type=book&type=comic` is a `400`: the valid `book` does not rescue the request.
- A type the user has no items of returns an empty `items` list on page 1, not an error; page 2 of the same filter is a `404`.
- An empty list without any filter behaves the same: page 1 is `200` with empty `items`, page 2 is `404`.
- A list sorted by rating follows the same page rule; this replaces the empty `items` for a page past the last one described in `specs/sort-by-rating.md`.
- An item whose type was changed (`PATCH /media/:id` still accepts `type`, see PRD rule 15) appears under its current type on the next request.
- Another user's items never appear in the list, filtered or not (PRD rule 5).

## Out of scope

- Several values for `status`, and returning `status` in the list response: a separate task.
- Types given as one comma-separated value (`?type=book,movie`).
- Excluding types ("everything except games").
- Other filters: title search, completion date.
- Any change to the set of media types.

## Open questions

None.
