---
type: ticket
status: ready
blocked-by: []
scopes: [tournament-runner]
---

# 01: A game service rejecting a match pauses its tournament

Part of [the spec](../spec.md); delivers user stories 1 and 2 (for start match), 3 and 4.

## What to build

A game service that refuses a match stops the tournament after that one match, and its owner can see why.

- **Calls to start match are classified:** a connection error or a `5xx` is retried with backoff; any `4xx` is permanent, whatever its body.
- **A permanent failure is a match error.** The match is recorded as errored, with its reason: the status code and, when the game service sent problem details, their body. A match error never produces a result and never counts in the standings.
- **A match error pauses the tournament.** No further match is started while it is paused; matches already running carry on, and their results are recorded and count.
- **Getting a tournament** shows its status, paused, and each errored match with its reason.

## Acceptance criteria

- [ ] A start match answered `5xx`, then `202`, starts the match without a match error.
- [ ] A start match answered `422` with problem details makes the match a match error whose reason shows the status code and the problem details.
- [ ] The tournament is paused after a match error, and no further start match is sent while it stays paused.
- [ ] A match already running when the tournament pauses still has its result polled, recorded and counted in the standings.
- [ ] An errored match has no result and doesn't count in the standings.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Pause a tournament on a match error](../../../../docs/adr/0060-pause-a-tournament-on-a-match-error.md).
- The [tournament runner's glossary](../../../../services/tournament-runner/docs/GLOSSARY.md) defines **Tournament status** and **Voided match**.
