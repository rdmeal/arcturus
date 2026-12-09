---
type: adr
status: accepted
date: 2026-12-09
summary: Every tournament format implements one interface that, from a stage's entrants, its format options and the results so far, returns the matches that can start next, the standings, and whether the stage is complete, so Swiss and elimination, whose pairings depend on earlier results, fit the same runner loop as round robin.
tags: [architecture]
---

# Generate each stage's matches from the results so far

## Context

A tournament format decides which entrants meet in a stage's matches, in what order, and how the results become standings (see [Run each tournament as a sequence of stages](./0061-run-each-tournament-as-a-sequence-of-stages.md)).

Round robin, the first format, can work out its whole schedule before any match is played. Most later formats can't. In single elimination, who plays in the next tournament round depends on who won the last one. In Swiss, pairings depend on the standings so far. If round robin is built around a schedule made upfront, the tournament runner's loop and data have to change when the first format that can't do that arrives.

## Decision

We will have every tournament format implement one interface. Given a stage's entrants, its format options and the results so far, a format returns:

- the matches that can start next;
- the current standings;
- whether the stage is complete.

The tournament runner asks the format again after each result. Round robin may return its whole schedule on the first call.

## Consequences

- Every format fits the same runner loop, so adding Swiss or elimination doesn't change how the runner drives a tournament.
- A format is a pure function of its inputs, so it can be unit-tested without a database or services.
- The runner has to avoid starting a match twice when the format returns it again. It compares against the matches already created.
- A voided match is simply one with no result, so a format that can carry on without it needs nothing more (see [Pause a tournament on a match error](./0060-pause-a-tournament-on-a-match-error.md)).

## Alternatives considered

- **Generating each stage's whole schedule upfront:** natural for round robin, but it can't express formats whose pairings depend on earlier results.
