# mediateka-api

REST API for a personal media list (books, movies, series, games). Express 5 + Prisma 7 (SQLite) + Zod 4, Node 24 running `.ts` directly via type stripping. Each feature lives in `src/<feature>/` as `*.router.ts` → `*.controller.ts` → `*.service.ts`, with Zod schemas in `*.schema.ts`.

## Docs

- `PRD.md` — product scope, business rules and open questions. Read it before changing behaviour: a new endpoint, a validation rule, a status/rating/completion change, or anything the user calls a feature or a rule. Where `PRD.md` and the code disagree, `PRD.md` is the target; open questions there are for the user to decide.
- `ROADMAP.md` — planned tasks in priority order. Read it when picking the next task or when the user asks what's planned.
- `docs/openapi.yaml` — the API contract, served at `/api-docs` in `development` only. Update it in the same change whenever an endpoint's path, method, input, response or errors change.
- `specs/` — one spec per feature. Read the feature's spec before working on a task from `ROADMAP.md`.

## Reuse before you write

Helpers:

- `validate({ body, query, params })` (`src/middleware/validate.ts`) — the only way to validate a request.
- `authenticate` + `getAuthUser(res)` (`src/middleware/authenticate.ts`) — protect a route and read the current user. Cookie handling: `readSessionToken`, `setSessionCookie`, `clearSessionCookie` in the same file.
- `applyCompletionRule(current, changes, now)` (`src/media/completion-rule.ts`) — the single source of truth for `status`/`rating`/`completedAt`. Every create and update of a media item goes through it.
- `mediaSelect` (`src/media/media.service.ts`) — the response shape of a media item; select through it so `userId` stays out of responses.
- `hashToken` (`src/helpers/hash-token.ts`) — sha256 for session tokens.
- `errorHandler` (`src/middleware/error-handler.ts`) — turns thrown errors into responses; `env` (`src/config/env.ts`) — validated config; `logger` (`src/logger.ts`); `prisma` (`src/db/prisma.ts`).

Schemas (extend these; build new ones from their parts):

- `src/media/media.schema.ts`: `mediaTypeSchema`, `mediaStatusSchema` (from Prisma enums), `titleSchema` (trimmed, 1–100), `ratingSchema` (int 1–5), `createMediaSchema`, `updateMediaSchema`, `listMediaQuerySchema`, `mediaIdParamsSchema`, plus inferred types (`CreateMediaInput`, …).
- `src/auth/auth.schema.ts`: `registerSchema`, `loginSchema` (email lowercased).
- `src/config/env.ts`: `envSchema` — add new env vars here and to `.env.example`.

## Errors

- Throw, never write error responses by hand: `createError(status, message)` from `http-errors` for 4xx, a `ZodError` with a `path` when the error belongs to a field (it lands in `errors.<field>`, see `completion-rule.ts`). Express 5 forwards async throws to `errorHandler`.
- A media item of another user is a 404 `"Media item not found"`, never 403. Scope every media query with `userId`.

## Checks

Run all three before handing work back:

```sh
npm run lint
npm run typecheck
npm run format:check
```

## Git

Work on `main`: commit and push there directly, without feature branches or pull requests.

## Pitfalls

- Validated `query` and `params` live in `res.locals.query` / `res.locals.params`; `req.query` and `req.params` stay raw. Only `body` replaces `req.body`. Type them via `Response<unknown, { query: ... }>` as in `src/media/media.controller.ts`.
- Relative imports carry the `.ts` extension. `erasableSyntaxOnly` is on: use union types and `as const` objects instead of TS `enum`, `namespace` or constructor parameter properties.
- Prisma enums and types come from `generated/prisma/` (gitignored). After editing `prisma/schema.prisma`, regenerate the client and add a migration; the generated folder is never edited by hand.
- The database enforces neither enum values nor the rating range (both stored as plain columns); Zod schemas and `applyCompletionRule` are the only guard.
- Body schemas are `z.strictObject` (unknown keys → 400); `listMediaQuerySchema` is `z.object` (unknown query keys ignored). Keep new schemas consistent with their kind.
- `npm run format` rewrites files in place; use `format:check` to verify.
- `npm run db:reset` wipes `dev.db` and reseeds it — run it only when the user asks.
