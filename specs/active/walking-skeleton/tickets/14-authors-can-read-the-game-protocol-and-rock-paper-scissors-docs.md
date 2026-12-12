---
type: ticket
status: ready
blocked-by: ["08"]
scopes: [arcturus, rock-paper-scissors]
---

# 14: Authors can read the game protocol guide and rock-paper-scissors' rules and contract

Part of [the spec](../spec.md); delivers user stories 15 and 16.

## What to build

A game author can write a game service, and a player author a rock-paper-scissors player, from the docs alone.

- **The game-author guide**, for authors, links the committed OpenAPI document and gives the rules it can't express: idempotency on the match ID and the request ID, retrying decision requests until the deadline, the forfeit rule, defaulting missing option keys, checking option combinations with a `422`, the replay `404` rule, seat order, problem details for errors, `traceparent` (recommended, not required), and compatibility: add options only with defaults, and never narrow or remove one while tournaments may use it.
- **Rock-paper-scissors' game rules**, for users: rounds, what beats what, how a match is won, scored and tied, and that a player who fails forfeits.
- **Rock-paper-scissors' game contract**, for authors: a one-line summary linking the rules, then the decision, the state, the history, the action, the seats and the option keys, the contract package, and the ID the game suggests for the operator config.

## Acceptance criteria

- [ ] The game-author guide covers every rule listed above and links the game protocol's committed OpenAPI document.
- [ ] The game rules doc describes the game without any protocol terms.
- [ ] The game contract doc matches rock-paper-scissors' contract package and links the rules.
- [ ] The README's "where to go next" table links the audience folders that gained their first doc.

## Notes

- This ticket has no code, but like the rest of this feature it starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done.
- Follow the writing-docs guide: the game rules go in the game's `use` folder and its game contract in its `extend` folder. The player-author guide waits for the spec for players.
