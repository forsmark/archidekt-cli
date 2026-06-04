# archidekt-cli

An agent-driven JSON CLI for reading and modifying Archidekt MTG data — decks, cards, your collection, deck folders, and user profiles.

## What it is

`archidekt-cli` is a thin, scriptable wrapper around the (unofficial) Archidekt API. Every command prints JSON to stdout and errors as JSON to stderr, so it is designed to be driven by an agent or piped into `jq`. Read commands need no authentication; writes require a token.

## Install

```bash
npm install
npm run build
```

This produces `dist/bin.js`, exposed as the `archidekt` binary (see the `bin` field in `package.json`). During development you can run the TypeScript entry point directly with `npm run dev -- <args>`.

## Auth

Reads (deck get/search, card search/get, public `user info <name>`) work with **no token**. Write commands and `auth status` need one.

Token resolution order:

1. `--token` flag
2. `ARCHIDEKT_TOKEN` environment variable
3. OS keychain (populated by `archidekt auth login`)

`archidekt auth login` prompts for username + password and stores the resulting token in the OS keychain (libsecret on Linux). On systems without keychain support, set `ARCHIDEKT_TOKEN` instead.

Check status before any authed command:

```bash
archidekt auth status   # exit 0 + reachable:true means the token works; exit 2 means log in
```

## Commands

| Intent | Command |
|---|---|
| Get a deck | `archidekt decks get <id>` |
| Search decks | `archidekt decks search --owner <user> --format <n> --page-size 10` |
| Create a deck | `archidekt decks create --file body.json` |
| Update a deck | `archidekt decks update <id> --file body.json` |
| Delete a deck | `archidekt decks delete <id>` |
| Search cards | `archidekt cards search --name "lightning bolt" --page-size 10` |
| Get a card | `archidekt cards get <id>` |
| List collection | `archidekt collection list --page-size 50` |
| Add to collection | `archidekt collection add --file cards.json` |
| Update collection quantities | `archidekt collection update --file cards.json` |
| Remove from collection | `archidekt collection remove --file cards.json` |
| List folders | `archidekt folders list` |
| Get a folder | `archidekt folders get <id>` |
| Create a folder | `archidekt folders create --file folder.json` |
| Update a folder | `archidekt folders update <id> --file folder.json` |
| Delete a folder | `archidekt folders delete <id>` |
| Current user | `archidekt user info` |
| Named user | `archidekt user info <username>` |
| Print a body template (no API call) | `archidekt <resource> <create\|update\|add\|remove> --schema` |

## Output contract

- **stdout** — JSON data only. This is the default format.
- **stderr** — error JSON `{"error":{"code","message","status","details"}}` plus any logs.
- `--pretty` renders human-readable tables; never use it when parsing programmatically.

Exit codes:

| Exit | Code | Meaning |
|---|---|---|
| 0 | — | Success |
| 1 | HTTP | Unclassified HTTP failure (show `error.message` / `error.status`) |
| 2 | AUTH_MISSING / AUTH_INVALID | Run `archidekt auth login` or set `ARCHIDEKT_TOKEN` |
| 3 | VALIDATION | Body or flags malformed (see `error.details`) |
| 4 | NOT_FOUND | The id doesn't exist or the deck is private |
| 5 | NETWORK | Transient — retry once |
| 6 | SCHEMA | Unofficial API drifted — surface `error.details` verbatim |

## Development

```bash
npm test           # vitest run
npm run build      # tsc -> dist/
npm run lint       # eslint
npm run test:live  # LIVE=1 tests that hit the real API
```
