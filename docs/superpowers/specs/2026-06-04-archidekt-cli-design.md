# archidekt-cli — Design

An agent-driven CLI wrapping the (unofficial, open-beta) Archidekt REST API for
Magic: The Gathering deck building. Cloned from the `hevy-cli` shape and bound by
the repo's [CLI Architecture contract](../../../../CLI_ARCHITECTURE.md).

## Goals

- Give an AI agent a predictable, JSON-only interface to Archidekt: read and
  mutate decks, search cards, manage the user's collection and deck folders.
- Obey the contract exactly: stdout = parseable JSON only; stderr = error JSON;
  `--pretty` opt-in; `--schema` prints a mutation body without a network call;
  stable exit codes; `auth status` probe; mutations via `--file`.

## Non-goals

- No human-first ergonomics beyond the opt-in `--pretty` flag.
- No coverage of Archidekt features outside the resources below (comments,
  playgroups, tournaments, primers, card pricing feeds).
- No offline cache or local deck store.

## Stack & conventions

Matches `hevy-cli` exactly:

- Node-compatible ESM, `"type": "module"`, `tsc` build (`.js` import specifiers).
- `commander` (CLI), `zod` (request + response source of truth), `cli-table3`
  (pretty tables). Same major versions as `hevy-cli`.
- `vitest` with dependency injection — inject `fetchFn`, `store`, and
  `stdout`/`stderr` writers; no global mocks. `msw` for HTTP-level tests.
  `@live`-tagged smoke tests gated behind `LIVE=1`.
- Binary name: `archidekt`, entry `src/bin.ts`, referenced from `package.json#bin`.

## API facts (verified 2026-06-04)

Base URL: `https://archidekt.com/api/`. Standard Django REST Framework: list
endpoints paginate with `{ count, next, previous, results }`.

| Operation | Method + path | Auth | Status verified |
|---|---|---|---|
| Deck by id | `GET /decks/{id}/` | none | 200 |
| Deck search | `GET /decks/v3/?…` | none | 200 |
| Card search | `GET /cards/v2/?name=…&pageSize=…` | none | 200 |
| Login | `POST /rest-auth/login/` | — | 405 on GET (POST-only, exists) |

Deck GET top-level keys (observed): `id, name, createdAt, updatedAt, deckFormat,
edhBracket, game, description, viewCount, featured, private, unlisted, owner,
parentFolder, categories, deckTags, cardPackage, cards, customCards`.

Card search `results[]` keys (observed): `id, artist, collectorNumber, uid,
displayName, releasedAt, edition, games, oracleCard, owned, prices, rarity,
globalCategories`.

Deck search params (from community docs): `owner, formats, colors, cards,
commanders, orderBy, descending, pageSize, logicalAnd`.

**Known unknowns — resolved during the relevant implementation slice, not now:**

1. **Auth header scheme.** Django rest-auth default returns `{"key": …}` and
   expects `Authorization: Token <key>`; the Archidekt web client uses
   `Authorization: Bearer <jwt>`. The auth slice POSTs a real login once,
   inspects the response, and pins the scheme in a single tested constant.
2. **Token expiry / refresh.** If login returns an expiring JWT, add a refresh
   layer (yazio-cli pattern). If it returns a static token, no refresh code is
   written (YAGNI). Decided by inspecting the login response.
3. **Mutation body shapes** for deck/collection/folder writes — derived from the
   corresponding GET response plus a `*BodyExample` constant per mutation,
   confirmed against a live write during that slice.
4. **Exact paths** for collection, folders, and card-by-id — the `/cards/`,
   `/decks/cards/`, and unversioned search paths return the React client
   fallback ("Client Unavailable"), so only versioned/observed paths are trusted.
   Each is confirmed with a probe before its client method is written.

## Auth model

No API key. Token obtained from credentials, then reused.

- `archidekt auth login` — prompts for username + password (password not echoed),
  `POST /rest-auth/login/`, stores the returned token in the OS keychain via
  `auth/token-store.ts` (secret-tool / `security` / Windows cred store, DI-friendly).
- Resolution precedence (`auth/resolver.ts`): `--token` flag → `ARCHIDEKT_TOKEN`
  env → keychain. First hit wins.
- `archidekt auth status` — exits `0` when a token resolves and validates against
  a lightweight authed endpoint, `2` when none is available. Agents run it first.
- `archidekt auth logout` — clears the keychain entry.
- Tokens are masked in any displayed output (`auth/mask.ts`).
- **Read commands require no auth** and run unauthenticated. Authed endpoints that
  resolve no token raise `AUTH_MISSING` (exit 2).

## Resources & commands

| Resource | Auth | Commands |
|---|---|---|
| `decks` | read public / write authed | `get <id>` · `search [--owner --format --colors --commander --order-by --descending --page-size]` · `create --file <path>` · `update <id> --file <path>` · `delete <id>` |
| `cards` | public | `search [--name --set --colors --type --oracle --page-size]` · `get <id>` |
| `collection` | authed | `list [--page-size]` · `add --file <path>` · `update --file <path>` · `remove --file <path>` |
| `folders` | authed | `list` · `get <id>` · `create --file <path>` · `update <id> --file <path>` · `delete <id>` |
| `user` | public / authed | `info [<username>]` — named user, or the logged-in user when omitted |
| `auth` | — | `login` · `status` · `logout` |

All `create`/`update`/`add`/`remove` commands accept `--file <path>` (or `--file -`
for stdin) and support `--schema` to print a minimal valid body and exit `0`
without any network call.

## Layout

Per §2 of the contract — full layout (5 resources, so `client/` and `schemas/`
stay split, not flattened):

```
src/
  bin.ts                  # shebang, commander program, global opts, top-level .catch()
  errors.ts               # ArchidektError, ErrorCode union, exitCodeFor()
  output.ts               # writeData() / writeError(), json|pretty, table renderers
  auth/
    resolver.ts           # resolveToken(): --token → env → keychain
    token-store.ts        # cross-platform keychain, DI-friendly
    mask.ts               # mask token for display
    login.ts              # POST /rest-auth/login/, password prompt
  client/
    http.ts               # createHttpClient(): fetch wrapper — query, timeout, retry, status→error
    _parse.ts             # parse(schema, data): zod → SCHEMA error on mismatch
    decks.ts cards.ts collection.ts folders.ts user.ts
  schemas/
    common.ts             # pagination envelope, ids, timestamps
    deck.ts card.ts collection.ts folder.ts user.ts   # + *BodyExample per mutation
  cli/
    _utils.ts             # runWithHttp(): resolve auth → build client → run → write
    _body.ts              # readBody(), emitSchema(), requireFile()
    auth.ts decks.ts cards.ts collection.ts folders.ts user.ts
  *.test.ts               # co-located
  e2e.test.ts             # @live smoke tests gated by LIVE=1
```

## Error model

One `ArchidektError` class carrying a typed `ErrorCode`; `toJSON()` →
`{ error: { code, message, status, details } }` on stderr.

```
AUTH_MISSING | AUTH_INVALID → exit 2
VALIDATION                  → exit 3
NOT_FOUND                   → exit 4
NETWORK                     → exit 5
SCHEMA                      → exit 6
HTTP                        → exit 1 (catch-all)
```

`http.ts` maps upstream: `401 → AUTH_INVALID`, `403 → AUTH_INVALID`,
`404 → NOT_FOUND`, `400/422 → VALIDATION`, `5xx → HTTP` (retryable),
fetch/abort → `NETWORK`. `_parse.ts` raises `SCHEMA` on response-schema mismatch
— important here because the API is open-beta and drifts. The "Client Unavailable"
HTML/text fallback is detected and surfaced as `SCHEMA` rather than parsed.

## Data flow

`bin.ts` wires global opts (`--pretty`, `--json`, `--token`, `--timeout`) and
installs the single top-level `.catch()` → `writeError` + `exit(exitCodeFor)`.
Each `cli/<resource>.ts` translates flags into a client call through
`runWithHttp` (resolve token → build client → run → write); no `fetch` or logic
there. Each `client/<resource>.ts` exports one lowercase object whose methods
build an `HttpRequest`, call the shared client, and `parse()` against a zod
schema. `schemas/` is the single source of truth for both directions.

## Testing

- Unit + HTTP tests co-located, DI everywhere (`fetchFn`, `store`, writers).
- `msw` handlers model each endpoint incl. the "Client Unavailable" fallback and
  401/404/5xx branches.
- `errors`/`output`/`resolver`/`token-store` get focused unit tests.
- `e2e.test.ts` `@live` (gated `LIVE=1`): real public deck read, deck search,
  card search; authed smoke tests run only when `ARCHIDEKT_TOKEN` is present.

## SKILL.md

A new `archidekt-cli` SKILL.md ships with the tool (per the contract, the
SKILL.md *is* the agent-facing contract): precondition `auth status`, output
contract, a recipe table per command, and the exit-code branching table.
