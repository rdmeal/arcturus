---
type: idea
summary: Add single elimination as the second tournament format, settling what happens when a match ends in a draw, how entrants are seeded, byes, and a third-place match.
scopes: [arcturus]
raised-in: discussion of tournament formats and player failures
---

# Tournaments can be run as single elimination

## The problem

Round robin is the only tournament format at first. Single elimination is the next one, because it forces the design round robin doesn't need: every match has to produce one entrant who advances, and the bracket needs seeding and byes. Its details were left until it's built, since nothing decided so far depends on them.

## What we know

- A tournament is one or more stages, each with its own tournament format, format options, matches and standings; a format generates its next matches from the entrants, its format options and the results so far, which fits elimination's pairings depending on earlier results.
- A result gives each seat a placement, ties allowed, and the game manifest says whether a game can tie and whether its results carry scores. Each format checks which games it supports from those facts, so single elimination will look at whether a game can tie.
- A game that can tie may force an extra tie-break match when an elimination match ends level.
- A void match counts as not played, which elimination can't do: someone has to advance. So voiding a match after a match error isn't offered in elimination.
- A forfeited seat is placed last and scored as a loss, so a forfeit decides an elimination match. A double forfeit doesn't: neither entrant has won.
- Terms are in the [glossary](../../docs/GLOSSARY.md): **Stage**, **Tournament format**, **Result**, **Forfeit**.

## What needs settling

- What decides a match that ends level: a tie-break match (how many, and with what game options), the score, the seed, or not offering the format for games that can tie.
- What happens after a double forfeit.
- How entrants are seeded: randomly, by the owner, or from a rating.
- How byes are given when the number of entrants isn't a power of two.
- Whether there's a third-place match, as a format option.
- Whether two-seat matches are the only shape, or multi-seat elimination (the top N of each match advance) is in scope.
