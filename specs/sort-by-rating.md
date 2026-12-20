# Feature: Sort the media list by rating

Status: in progress (see `ROADMAP.md`).

## Goal

A user can see their media list ordered by rating, best or worst first, to find what they liked most or least. The usual order of the list, newest first (PRD rule 16), stays the default.

## Behaviour

Done when:

1. `GET /media` without `sort` returns items newest first, exactly as today.
2. `GET /media?sort=rating` sorts items by rating. `rating` is the only accepted value of `sort`.
3. `order` sets the direction of the rating sort: `desc` is highest rating first, `asc` is lowest rating first. Without `order`, the direction is `desc`.
4. Items with no rating come after all rated items, in both directions.
5. Items with the same rating, and items with no rating, are ordered newest first among themselves, in both directions.
6. Sorting by rating combines with the `status` filter and with pagination (`page`, `perPage`) in one request. For example, `?status=completed&sort=rating` returns only completed items, highest rating first, one page at a time.
7. Paging through a list sorted by rating shows every matching item exactly once: none is repeated or skipped across pages, as long as the list does not change between requests.
8. These requests return `400`, with the error under the parameter's name in `errors`:
   - `sort` with any value other than `rating`, including an empty value (`sort=`);
   - `order` with any value other than `asc` or `desc`, including an empty value (`order=`);
   - `order` without `sort=rating`.

   Unknown query parameters are still ignored.

9. The list response always has the fields `sort` and `order` beside `items`, `page`, `perPage`, `totalItems` and `totalPages`:
   - with `sort=rating`: `"sort": "rating"` and `"order"` set to the applied direction, `"desc"` when the request has no `order`;
   - without `sort`: `"sort": null` and `"order": null`.
10. `docs/openapi.yaml` describes `sort` and `order` with their values and defaults, the order of items without a rating, the `400` cases from item 8, and the `sort` and `order` fields of the response.
11. `PRD.md` records the feature:
    - rule 16 says the list can also be sorted by rating in either direction, items without a rating last, items with the same rating newest first;
    - the open question about filters and sort orders no longer lists sorting by rating; the other options in it stay open.

## Edge cases

- With `status=planned` or `status=in_progress`, no item has a rating (PRD rule 9), so `sort=rating` gives the same item order as the default: newest first. The response still says `"sort": "rating"`.
- A list where no item has a rating is ordered newest first, in both directions.
- A completed item with no rating sorts together with planned and in-progress items: after every rated item, newest first among them.
- When an item gains, changes or loses its rating (PRD rules 10 and 13), its place in the sorted list changes on the next request.
- A page past the last one returns an empty `items` list, as the list does today. The response still has `sort` and `order`.
- Another user's items never appear in the list, sorted or not (PRD rule 5).
- `order=asc` without `sort` is a `400`: it does not mean oldest first.

## Out of scope

- Sorting by any other field: title, completion date, oldest first by creation date.
- A value of `sort` for the default order (such as `sort=createdAt`): the default is reached only by leaving `sort` out.
- Sorting by several fields chosen by the client.
- Filtering by type (a separate task in `ROADMAP.md`).
- Any change to how ratings are set, replaced or cleared.

## Open questions

None.
