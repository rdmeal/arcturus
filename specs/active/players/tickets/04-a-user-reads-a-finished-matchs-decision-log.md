---
type: ticket
status: ready
blocked-by: []
scopes: [player-gateway, tournament-runner]
---

# 04: A user reads a finished match's decision log

Part of [the spec](../spec.md); delivers user stories 12, 13 and 14.

## What to build

A user who wants to know why a player won, lost or forfeited reads the match's decision log, once the match has finished.

- **The gateway records**, for each decision request: the envelope sent, every delivery attempt (its time, status, latency and error), the response body capped at 64 KiB, and the decision outcome sent to the game. It never records headers, so the match token, the player secret and the signature can't reach it. The log is kept indefinitely.
- **The gateway serves a match's log** from an internal query.
- **The runner serves it to users:** it checks that the match has finished, then fetches the log from the gateway. A running match's log is a `404`.

## Acceptance criteria

- [ ] A finished match's decision log shows each decision request with its envelope, delivery attempts, response and decision outcome.
- [ ] A running match's decision log is a `404` from the runner, and the gateway isn't asked.
- [ ] A logged decision contains no match token, no player secret and no `webhook-signature`.
- [ ] A response body over 64 KiB is stored cut to 64 KiB.
- [ ] An unknown match is a `404`.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Show replays from the game's own page on a separate origin](../../../../docs/adr/0006-show-replays-from-game-pages-on-a-separate-origin.md) (the decision log as the fallback view of a finished match).
- The gateway's query is unauthenticated, a known gap. The runner's client for it is faked with MSW in the runner's tests.
