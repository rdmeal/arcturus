---
type: ticket
status: ready
blocked-by: ["01"]
scopes: [tournament-runner]
---

# 02: A game service that loses a match or returns a malformed result is a match error

Part of [the spec](../spec.md); delivers user stories 1 and 2 (for polling and retries used up).

## What to build

Every way a game service can fail a match ends in a match error that pauses the tournament, instead of a match left running. This closes the walking skeleton's first known gap.

- **A `404` when polling** a match the runner started is a match error.
- **A malformed result**, one that fails validation against the game's stored manifest, is a match error, and isn't stored as a result.
- **Retries used up**, on start match or on polling, are a match error. After its last attempt a job just stops, so the work that calls the game service records the match error itself before giving up.
- Polling a match whose game service answers `5xx` or can't be reached keeps retrying until then.

## Acceptance criteria

- [ ] Polling a started match that the game service answers with `404` makes it a match error and pauses the tournament.
- [ ] A result that fails validation makes the match a match error, with the validation failure as its reason, and the result isn't stored.
- [ ] A start match that fails with `5xx` on every attempt becomes a match error once its retries are used up.
- [ ] Polling that fails with `5xx` on every attempt becomes a match error once its retries are used up.
- [ ] A `5xx` on one poll followed by a result records the result, with no match error.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Pause a tournament on a match error](../../../../docs/adr/0060-pause-a-tournament-on-a-match-error.md) and [Poll game services for match results](../../../../docs/adr/0068-poll-game-services-for-match-results.md).
- How a job knows it is on its last attempt is settled when this ticket is planned; the background job pattern's rule 16 says the slice records that it gave up.
