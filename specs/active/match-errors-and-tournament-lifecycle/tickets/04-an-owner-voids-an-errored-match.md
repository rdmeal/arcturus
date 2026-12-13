---
type: ticket
status: ready
blocked-by: ["03"]
scopes: [tournament-runner]
---

# 04: An owner voids an errored match

Part of [the spec](../spec.md); delivers user stories 6, 7 and 11 (for void).

## What to build

An owner decides an errored match will never be played, and the tournament carries on without it.

- **Voiding** marks an errored match as a voided match: never played, never scored. It is allowed only where the tournament format can carry on without the match; round robin can, so the format interface says so for each format.
- **The tournament resumes by itself** once no match error is outstanding, or completes if every other match has a result.
- **Voiding a match with no outstanding match error is a `409` problem**, as is voiding where the format doesn't allow it.

## Acceptance criteria

- [ ] Voiding an errored match marks it voided, and it is never counted in the standings.
- [ ] Voiding the last outstanding match error resumes the tournament, or completes it when every other match has a result.
- [ ] Round robin's standings after a void are computed as if the match had never been scheduled.
- [ ] Voiding a match without an outstanding match error is a `409`.
- [ ] A format that can't carry on without a match refuses to void it with a `409` (shown with a test format, since round robin always can).

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Pause a tournament on a match error](../../../../docs/adr/0060-pause-a-tournament-on-a-match-error.md) and [Generate each stage's matches from the results so far](../../../../docs/adr/0062-generate-each-stages-matches-from-the-results-so-far.md).
- The [tournament runner's glossary](../../../../services/tournament-runner/docs/GLOSSARY.md) defines **Tournament status** and **Voided match**.
