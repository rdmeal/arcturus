---
type: ticket
status: ready
blocked-by: ["09"]
scopes: [player-gateway]
---

# 10: The player gateway retries, rejects and times out

Part of [the spec](../spec.md); delivers the gateway side of user story 12.

## What to build

The player gateway handles a player that is slow, flaky or broken, and always tells the game something by the deadline.

- **Each response is classified:** a `200` with a valid body is the action; a `202` stops retries and waits for the deadline; connection errors, the delivery attempt timeout, `5xx`, `408` and `429` are retried with backoff until the deadline (honouring `Retry-After` when it is sooner); anything else (another `2xx`, any `3xx`, another `4xx`, a malformed or oversized `200` body) is an invalid response, with no retry.
- **The delivery attempt timeout** comes from the gateway's config (default 10 seconds), capped by the time left before the deadline.
- **An invalid response** is sent to the game as an invalid-response decision outcome with a readable message.
- **A timeout** is sent at the deadline when the request is still open, by a job queued for the deadline when the request arrives. A request already past its deadline is answered `202` and a timeout is sent at once, without contacting the player.

## Acceptance criteria

- [ ] A `5xx`, then a `200`, delivers the action after a retry.
- [ ] A `408` or `429` is retried, and `Retry-After` is honoured when it is sooner than the deadline.
- [ ] A player slower than the delivery attempt timeout is retried until the deadline.
- [ ] A `3xx`, a `404`, a `204`, a malformed body, or a body over 64 KiB is reported as an invalid response at once, with no retry.
- [ ] A player that never answers produces a timeout decision outcome at the deadline, and nothing after it.
- [ ] A `202` from the player stops retries and produces a timeout at the deadline.
- [ ] A request already past its deadline produces a timeout without the player being contacted.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Classify each player response as an action, a retry or an invalid response](../../../../docs/adr/0076-classify-player-responses-as-action-retry-or-invalid.md) and [Let the game decide what a player failure means](../../../../docs/adr/0059-let-the-game-decide-what-a-player-failure-means.md).
- Replying later through `submit-action` is out of scope (the spec for players); until then, a `202` just waits for the timeout.
- Time-dependent tests follow the service API test pattern's rules for retries and scheduled jobs.
