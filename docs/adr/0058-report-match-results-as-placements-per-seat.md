---
type: adr
status: accepted
date: 2026-12-09
summary: A match result gives each seat a placement, tied seats sharing one, with an optional score per seat and forfeited seats placed last and scored as a loss, and the game manifest says only whether ties can happen and whether results carry scores, so every tournament format handles one shape and checks which games it supports from those facts.
tags: [architecture, game-protocol]
---

# Report every match result as a placement per seat

## Context

A game service decides when a match is over and reports its result to the tournament runner (see [Give game services ownership of match state](./0002-give-game-services-ownership-of-match-state.md)). Tournament formats, a platform concept that games know nothing about, turn those results into standings. So the result is the one thing every game and every format must agree on, and its shape is part of the game protocol.

Games differ in what a match produces. Rock-paper-scissors gives a win, a loss or a draw between two seats. A four-seat card game gives an order of finish, possibly with ties. Some games produce points. An earlier proposal had each game declare one of four outcome types (`win-loss-draw`, `win-loss`, `ranking`, `score`), and each format check whether it could handle the type. Every format would then need a code path per type, and a score-only game would still have to be ranked somehow before standings could use it.

Formats also need to know a few facts about a game before running it. Round robin needs a game that allows the number of seats it pairs. Single elimination needs to know whether a match can end level.

A seat can also lose by failing rather than by play: its player times out or uses up its error budget, and the match ends with that seat forfeited (see [Let the game decide what a player failure means](./0059-let-the-game-decide-what-a-player-failure-means.md)).

## Decision

We will report every match result, in every game, as a **placement for each seat**: 1st, 2nd and so on, where tied seats share a placement. A two-seat win is (1, 2) and a draw is (1, 1); a four-seat game might be (1, 1, 3, 4).

- **Scores are optional.** A game may add a numeric score per seat, used for tie-breaks and display.
- **The game manifest states two facts** about results: whether ties can happen, and whether results carry scores. It doesn't declare an outcome type.
- **Forfeits are marked in the result.** The game protocol requires forfeited seats to be placed below every seat that didn't forfeit, tied with each other. A double forfeit in a two-seat match is (1, 1).
- **Every format scores a forfeited seat as a loss**, whatever its placement. A double forfeit is a loss for both seats, not a draw.
- **Each format checks which games it supports** from the game's allowed player counts and these two facts. The setup UI and the API offer only supported formats for a game.

## Consequences

- Every format handles one result shape, so adding a format doesn't multiply code paths by outcome types.
- Win, loss and draw games, multi-seat games and scored games all fit without special cases.
- Two players that both fail can't earn a draw each.
- A game whose natural result is only a score has to turn it into placements itself; it can still report the score alongside.
- The game protocol session writes the result shape, the forfeit rule and the two manifest facts into the protocol.

## Alternatives considered

- **Per-game outcome types** (`win-loss-draw`, `win-loss`, `ranking`, `score`): more expressive, but every format needs a code path for each type, and a score-only game still has to be ranked.
- **Treating a double forfeit as a draw**, since the placements tie: it would reward two failing players with draw points.
