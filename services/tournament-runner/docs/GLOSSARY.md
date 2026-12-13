---
type: glossary
---

# Tournament runner

The language of the tournament runner: which games can be played, how tournaments move through their life, and what an owner can do when a match fails. Terms shared across Arcturus are in the [shared glossary](../../../docs/GLOSSARY.md).

## Language

**Available game**:
A game in the operator config whose last manifest fetch gave a valid manifest of a game protocol major the runner supports. Not to be confused with a game that has a stored manifest: the runner keeps a game's last good manifest after later fetches fail, so an unavailable game may still have one.

**Tournament status**:
Where a tournament is in its life. **Draft**: being set up, editable, with no matches. **Running**: matches are being started and played. **Paused**: a match error stopped new matches from starting until the owner deals with it; matches already running carry on. **Completed**: every stage is complete and the standings are final. **Cancelled**: ended by its owner, with running matches ended without a result and the standings so far kept.

**Voided match**:
A match that hit a match error and that its owner chose never to play or score, so the tournament can carry on without it. Not to be confused with **Forfeit**, where a player failed and the match does count.
