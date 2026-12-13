---
type: ticket
status: ready
blocked-by: ["01"]
scopes: [tournament-runner]
---

# 03: An owner retries an errored match

Part of [the spec](../spec.md); delivers user stories 5, 7 and 11 (for retry).

## What to build

An owner whose tournament paused on a match error plays the match again once the problem is fixed, and the tournament carries on.

- **Retrying** an errored match starts a new match, with a new match ID, the same seats and entrants, and the same settings, by sending the game service a fresh start match. The errored match is kept, marked as replaced by the new one, so what happened stays visible.
- **The tournament resumes by itself** once it has no outstanding match error: it is running again, and starts the matches it held back while paused. Retrying one of two outstanding match errors leaves it paused.
- **Retrying a match with no outstanding match error is a `409` problem**, and so is retrying a match of a tournament that isn't paused.

## Acceptance criteria

- [ ] Retrying an errored match sends a start match with a new match ID, the same seats and the same settings.
- [ ] The errored match is shown as replaced by the new match.
- [ ] With one outstanding match error, retrying it resumes the tournament, and the matches held back are started.
- [ ] With two outstanding match errors, retrying one leaves the tournament paused.
- [ ] The new match's result counts in the standings, and the tournament completes once every match has a result.
- [ ] Retrying a match without an outstanding match error is a `409`.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Pause a tournament on a match error](../../../../docs/adr/0060-pause-a-tournament-on-a-match-error.md) and [Give game services ownership of their match state](../../../../docs/adr/0002-give-game-services-ownership-of-match-state.md) (start match is idempotent on the match ID, so a retry needs a new one).
- The rule that a tournament resumes once no match error is outstanding is built here, and reused by ticket 04.
