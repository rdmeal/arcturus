---
type: ticket
status: ready
blocked-by: ["01"]
scopes: [arcturus, rock-paper-scissors]
---

# 06: Rock-paper-scissors plays a match through the player gateway

Part of [the spec](../spec.md); delivers the game side of user stories 9 and 10.

## What to build

The rock-paper-scissors game service plays a whole match between two well-behaved players, through the player gateway.

- **The game protocol package** gains the start-match, cancel-match, get-match-result and receive-decision-outcome routes, the gateway's request-decision route, the result schema and the decision outcome schema. Its committed OpenAPI document follows.
- **Rock-paper-scissors' contract package** gains its game contract: the one decision, `choose`; the action, a bare `"rock"`, `"paper"` or `"scissors"`; the state (the round being decided, the number of rounds, the scores); and the history (finished rounds, each with both seats' actions and the winner, or none for a draw).
- **Start match** validates and stores the match and answers `202`, then plays it. Invalid options are a `422` with problem details, a missing option key takes the game's default, and starting the same match again starts it once.
- **Each round**, the game sends a decision request for each seat to the gateway, with the match token, retrying connection errors and `5xx` until the deadline. A decision outcome with an action is stored, idempotently by request ID; a late, repeated or closed one is answered `204` and ignored. When both seats have acted, the round resolves.
- **The result:** once every round is played, the match is completed with a placement and a score (rounds won) for each seat. Before that, get-match-result says the match is running; for an unknown match it is a `404`.
- **Cancel match** stops the match without a result; for an unknown or finished match it does nothing.

## Acceptance criteria

- [ ] Starting a match answers `202`, and the gateway receives a decision request for each seat with the match token, the seat's state and history, and a deadline.
- [ ] Actions for both seats resolve the round, and the next round's requests show it in the history.
- [ ] After the last round, get-match-result returns placements and scores that parse with the game protocol's result schema; a drawn match places both seats first.
- [ ] Starting the same match twice plays it once; invalid options are a `422`; a missing `rounds` defaults to 3.
- [ ] A repeated or late decision outcome is answered `204` and changes nothing.
- [ ] A cancelled match sends no more decision requests and never has a result.
- [ ] get-match-result is `404` for an unknown match.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Give game services ownership of their match state](../../../../docs/adr/0002-give-game-services-ownership-of-match-state.md), [Poll game services for match results](../../../../docs/adr/0068-poll-game-services-for-match-results.md), [Have games default option keys missing from start match](../../../../docs/adr/0074-have-games-default-option-keys-missing-from-start-match.md) and [Serialise work on a match with a row lock](../../../../docs/adr/0023-serialise-work-on-a-match-with-a-row-lock.md).
- The gateway is faked with MSW from the game protocol package. Player failures and re-requests come in ticket 08.
