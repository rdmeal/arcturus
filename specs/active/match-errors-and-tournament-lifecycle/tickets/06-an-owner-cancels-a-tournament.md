---
type: ticket
status: ready
blocked-by: ["01"]
scopes: [tournament-runner]
---

# 06: An owner cancels a tournament

Part of [the spec](../spec.md); delivers user stories 9, 10 and 11 (for cancel).

## What to build

An owner stops a tournament they no longer want.

- **Cancelling** is allowed from draft, running and paused, and makes the tournament cancelled.
- **Its running matches are ended:** the runner sends cancel match for each, stops polling them, and starts no more.
- **The standings so far are kept** and stay visible, and no later result changes them: a result arriving for a cancelled match is ignored, without an error.
- **Cancelling a completed or already cancelled tournament is a `409` problem.**

## Acceptance criteria

- [ ] Cancelling a draft makes it cancelled, with no call to the game service.
- [ ] Cancelling a running tournament sends cancel match for every running match, and no further start match.
- [ ] Cancelling a paused tournament makes it cancelled, and its outstanding match errors can no longer be retried or voided.
- [ ] A cancelled tournament still shows its standings so far, and a result reported afterwards doesn't change them.
- [ ] Cancelling a completed or cancelled tournament is a `409`.

## Notes

- Like the rest of this feature, this ticket starts only once [the walking skeleton](../../walking-skeleton/spec.md) is done.
- [Pause a tournament on a match error](../../../../docs/adr/0060-pause-a-tournament-on-a-match-error.md).
- Ignoring a late result is also needed by ticket 05: whichever lands first builds it, and the other checks it.
- The [tournament runner's glossary](../../../../services/tournament-runner/docs/GLOSSARY.md) defines **Tournament status** and **Voided match**.
