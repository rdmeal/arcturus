---
type: ticket
status: ready
blocked-by: ["01"]
scopes: [tournament-runner]
---

# 05: A match that runs too long is ended as a match error

Part of [the spec](../spec.md); delivers user stories 8 and 10.

## What to build

A game service that never finishes a match can't hold a tournament up forever.

- **When a match starts**, a job is queued to run when its maximum match duration passes. If the match has a result by then, the job does nothing.
- **Otherwise** the runner sends the game service cancel match, stops polling the match, and records a match error whose reason is that it passed its maximum match duration. The tournament pauses as for any match error.
- **A result that arrives later** for the match is ignored, without an error.

## Acceptance criteria

- [ ] A match still running when its maximum match duration passes gets cancel match, becomes a match error with that reason, and the tournament pauses.
- [ ] A match with a result before its maximum match duration is untouched when the duration passes.
- [ ] Polling for the ended match stops.
- [ ] A result the game service reports afterwards is ignored, and the standings don't change.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Let the game decide what a player failure means](../../../../docs/adr/0059-let-the-game-decide-what-a-player-failure-means.md), [Pause a tournament on a match error](../../../../docs/adr/0060-pause-a-tournament-on-a-match-error.md) and [Poll game services for match results](../../../../docs/adr/0068-poll-game-services-for-match-results.md).
- Ignoring a late result is also needed by ticket 06: whichever lands first builds it, and the other checks it.
- Time-dependent tests follow the service API test pattern's rules for scheduled jobs.
