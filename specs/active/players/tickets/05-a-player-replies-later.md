---
type: ticket
status: ready
blocked-by: ["02", "04"]
scopes: [arcturus, player-gateway]
---

# 05: A player replies later through submit-action

Part of [the spec](../spec.md); delivers user stories 4 (the gateway's side), 9, 10 and 11.

## What to build

A human player or a slow agent acknowledges a decision request with a `202`, then submits its action before the deadline.

- **The player protocol package** gains the submit-action route under `/player-protocol/v1/`, and its committed OpenAPI document follows.
- **Submit-action** takes the request ID and the action, with the player secret as a bearer token, for a request the player answered with `202`. It answers `204` when accepted, and the action reaches the game as a decision outcome; `400` for a malformed body, with the request still open and no cost to the error budget; `401` for a missing or wrong secret, a rotated-out one included; `404` for an unknown request or another player's; and `409` for a request already answered, timed out or superseded.
- **The submission is recorded** in the decision log.
- **A player's `traceparent` is ignored:** the request doesn't join or extend Arcturus's trace.

## Acceptance criteria

- [ ] A `202` followed by a submit-action before the deadline delivers the action to the game, and no timeout follows.
- [ ] A malformed submit-action is a `400`, and a correct one after it is still accepted, with the error budget unchanged.
- [ ] A missing or wrong secret, or the secret from before a rotation, is a `401`.
- [ ] An unknown request ID, or one belonging to another player, is a `404`.
- [ ] A submit-action for a request that has timed out or been answered is a `409`.
- [ ] The decision log shows the submission.
- [ ] A `traceparent` sent with submit-action doesn't become the parent of the gateway's span.
- [ ] The player protocol's committed OpenAPI document includes submit-action.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Sign requests to players with Standard Webhooks, keyed by one player secret](../../../../docs/adr/0078-sign-requests-to-players-with-standard-webhooks.md), [Classify each player response as an action, a retry or an invalid response](../../../../docs/adr/0076-classify-player-responses-as-action-retry-or-invalid.md), [Version the player protocol by major version, declared when a player is registered](../../../../docs/adr/0075-version-the-player-protocol-by-major-declared-at-registration.md) and [Ignore trace context from players](../../../../docs/adr/0044-ignore-trace-context-from-players.md).
- Finding the supported way to stop trace extraction on this route (for example, the HTTP instrumentation's ignore hook with the server span started by hand) is part of planning.
- Exposing submit-action to the internet is out of scope.
