---
name: archidekt-cli
description: Use when the user asks to read, search, or modify Archidekt MTG data (decks, cards, the user's collection, deck folders, user profiles). Wraps the unofficial Archidekt API via the archidekt CLI.
---

# Archidekt CLI

The `archidekt` binary is on PATH. Use it directly. Reads need no auth; writes do.

## Precondition for authed commands — run first

```bash
archidekt auth status
```
- Exit `0` with `reachable: true` → token works.
- Exit `2` → tell the user to run `archidekt auth login` (do not run it — it prompts).

Read commands (deck get/search, card search/get, public `user info <name>`) work with no token.

## Output contract
- **stdout** = JSON data only. Default format.
- **stderr** = error JSON `{"error":{"code","message","status","details"}}` plus logs.
- Never use `--pretty` when parsing programmatically.

## Recipes
| Intent | Command |
|---|---|
| Get a deck | `archidekt decks get <id>` |
| Search decks | `archidekt decks search --owner <user> --format <n> --page-size 10` |
| Create a deck | `archidekt decks create --file body.json` (`--schema` for a template) |
| Update a deck | `archidekt decks update <id> --file body.json` |
| Delete a deck | `archidekt decks delete <id>` |
| Search cards | `archidekt cards search --name "lightning bolt" --page-size 10` |
| Get a card | `archidekt cards get <id>` |
| List collection | `archidekt collection list --page-size 50` |
| Add to collection | `archidekt collection add --file cards.json` (`--schema` for shape) |
| Update collection quantities | `archidekt collection update --file cards.json` |
| Remove from collection | `archidekt collection remove --file cards.json` |
| List folders | `archidekt folders list` |
| Get a folder | `archidekt folders get <id>` |
| Create a folder | `archidekt folders create --file folder.json` |
| Update a folder | `archidekt folders update <id> --file folder.json` |
| Delete a folder | `archidekt folders delete <id>` |
| Current user | `archidekt user info` |
| Named user | `archidekt user info <username>` |
| Get a body template | `archidekt <resource> <create|update|add|remove> --schema` (no API call) |

## Error branching
| Exit | Code | Action |
|---|---|---|
| 2 | AUTH_MISSING / AUTH_INVALID | Ask the user to run `archidekt auth login` |
| 3 | VALIDATION | Body/flags malformed — show `error.details`, re-ask |
| 4 | NOT_FOUND | The id doesn't exist or the deck is private |
| 5 | NETWORK | Transient — retry once |
| 6 | SCHEMA | Unofficial API drifted (or wrong path) — surface details verbatim |
| 1 | HTTP | Show `error.message` and `error.status` |
