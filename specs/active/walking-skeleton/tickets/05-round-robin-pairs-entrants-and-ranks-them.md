---
type: ticket
status: ready
blocked-by: ["02"]
scopes: [tournament-runner]
---

# 05: Round robin pairs entrants and ranks them

Part of [the spec](../spec.md); delivers user story 11.

## What to build

The round robin tournament format exists as pure logic behind the format interface: from a stage's entrants, its format options and the results so far, it returns the matches that can start, the standings, and whether the stage is complete.

- **Pairing** uses the circle method. With an odd number of entrants, one sits out each tournament round (a bye, which scores nothing and isn't a match). Seats balance within a leg, so each entrant takes the first seat about half the time, and every pair swaps seats in each new leg. Every match of the stage is returned at once.
- **Scoring:** a placement of 1 alone is a win, 1 shared is a draw, 2 is a loss, and a forfeited seat always scores the loss points.
- **Ranking:** points, then head-to-head points among the tied entrants only, then wins, then total score when the game reports scores; entrants still tied share a place.
- **Support:** round robin supports a game whose allowed player counts include 2.

## Acceptance criteria

- [ ] With four entrants and one leg, every pair meets once, in six matches.
- [ ] With five entrants, each sits out exactly one tournament round, and no bye is a match.
- [ ] With two legs, every pair meets twice with seats swapped.
- [ ] Within a leg, no entrant takes the first seat more than one match more often than the second.
- [ ] A double forfeit scores the loss points for both entrants.
- [ ] A three-way tie on points is broken by head-to-head points; a tie that survives every step is a shared place.
- [ ] The stage is complete once every match has a result, and not before.

## Notes

- [Generate each stage's matches from the results so far](../../../../docs/adr/0062-generate-each-stages-matches-from-the-results-so-far.md) and [Report every match result as a placement per seat](../../../../docs/adr/0058-report-match-results-as-placements-per-seat.md).
- This is pure domain logic, so it is unit-tested ([Test services mostly through their API, in-process](../../../../docs/adr/0032-test-services-through-their-api.md)). It is a module of the runner, not a package.
