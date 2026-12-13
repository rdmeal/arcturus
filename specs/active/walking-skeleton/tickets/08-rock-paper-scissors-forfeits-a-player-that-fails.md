---
type: ticket
status: ready
blocked-by: ["07"]
scopes: [arcturus, rock-paper-scissors]
---

# 08: Rock-paper-scissors forfeits a player that fails

Part of [the spec](../spec.md); delivers user stories 12 and 13.

## What to build

A player that fails can't stall a rock-paper-scissors match: it gets feedback on a mistake, and forfeits when it runs out of chances or time.

- **An illegal action** (anything but the three actions) costs the seat one from its error budget, and the seat is asked again with a new request ID, the attempt number, the error budget remaining, and a `previousAttempt` saying what was wrong and echoing the rejected action.
- **An invalid response** reported by the gateway costs the error budget in the same way, and is re-requested with the gateway's message.
- **A player failure** (a timeout, or the error budget used up) ends the match with that seat forfeited. If both seats fail on the same decision, both are forfeited and share the placement.
- The game protocol package's decision outcome and decision request schemas gain what this needs.

## Acceptance criteria

- [ ] An illegal action is re-requested with `previousAttempt` carrying the `illegal-action` error, a message and the rejected action, and with the attempt number and the error budget remaining.
- [ ] An invalid-response outcome is re-requested with `previousAttempt` carrying the `invalid-response` error.
- [ ] A seat that uses up its error budget forfeits: the result places it last and marks it forfeited.
- [ ] A timeout forfeits the seat at once, with no re-request.
- [ ] Both seats failing on the same decision gives a result with both placed first and both forfeited.
- [ ] A forfeit's result parses with the game protocol's result schema.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Let the game decide what a player failure means](../../../../docs/adr/0059-let-the-game-decide-what-a-player-failure-means.md), [Report every match result as a placement per seat](../../../../docs/adr/0058-report-match-results-as-placements-per-seat.md) and [Classify each player response as an action, a retry or an invalid response](../../../../docs/adr/0076-classify-player-responses-as-action-retry-or-invalid.md).
