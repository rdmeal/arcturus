---
type: adr
status: accepted
date: 2026-12-09
summary: The player gateway reports a timed-out player to the game service, which already counts the error budget and decides whether to play a default action or end the match with that seat forfeited; a player failure is never retried at match level, and the tournament runner only ends matches that pass a maximum match duration, so games can keep rules like folding on timeout.
tags: [architecture, game-protocol, player-protocol]
---

# Let the game decide what a player failure means

## Context

A player failure is a player timing out or using up its error budget in a match. [Build Arcturus as services connected by HTTP](./0001-build-arcturus-as-services-connected-by-http.md) had both reported to the tournament runner, which would decide what happens to the match: the player gateway reported timeouts to the runner, and the game service reported a used-up error budget. [Deliver decision requests through a player gateway](./0003-deliver-decision-requests-through-a-player-gateway.md) likewise said the gateway reports a player that never answers to the runner. The policy itself was left open.

Only the game knows what a failure should mean in its rules. Many games play a **default action** on timeout: a poker player who doesn't act folds, and the hand goes on. In a multi-seat game the other seats may be able to carry on without the failed one. A runner that stops the match on every failure can't express either, and one failure in a four-seat game would end everyone's match.

The game service is also already the one waiting for the missing action, and it already counts the error budget, because only it knows whether an action is legal.

Before a failure is reported, the player has already had several chances. The gateway resends each decision request with backoff until the deadline, and invalid actions are re-requested with feedback until the error budget runs out. Both the deadline and the error budget are tournament settings, and the error budget is per match.

Game services are trusted (see [Co-host game services and register players at runtime](./0005-co-host-game-services-and-register-players-at-runtime.md)), but one can still be buggy and never finish a match.

## Decision

We will let the game service decide what a player failure means.

- **The player gateway reports a timed-out player to the game service**, not to the tournament runner. This replaces the timeout report to the runner in [Build Arcturus as services connected by HTTP](./0001-build-arcturus-as-services-connected-by-http.md) and in [Deliver decision requests through a player gateway](./0003-deliver-decision-requests-through-a-player-gateway.md), and the runner deciding what happens to the match. The rest of both ADRs stands.
- **The game handles timeouts and a used-up error budget alike.** It either plays a default action and carries on, or ends the match and reports a result with the failed seat forfeited (see [Report every match result as a placement per seat](./0058-report-match-results-as-placements-per-seat.md)).
- **The tournament runner learns of a player failure only through the result.** There is no separate failure report.
- **A player failure is final for its match.** The match isn't replayed, however the tournament is configured. A tournament tunes how forgiving it is only through the decision deadline and the error budget.
- **The tournament runner backstops with a maximum match duration**, a match setting. A match with no result by then is ended by the runner, as a match error rather than a player failure (see [Pause a tournament on a match error](./0060-pause-a-tournament-on-a-match-error.md)).

## Consequences

- Games can have default-action rules, and multi-seat games can carry on without a failed seat.
- The gateway reports to one place for every decision: the game service that sent it. The gateway → runner call is left with endpoint lookups only.
- A flaky player can't wipe out a match it was losing by failing, and the other players' work isn't thrown away.
- Each game implements its own failure handling, as it already implements its match loop and deadlines. An SDK can provide the common case (forfeit on failure).
- A buggy game that never ends a match is caught only when the maximum match duration passes.
- The game protocol and player protocol sessions write the timeout report to the game service, and the forfeit rule, into the protocols. [Architecture](../ARCHITECTURE.md) shows the new flow.

## Alternatives considered

- **The gateway reports timeouts to the tournament runner, which stops the match and records a forfeit** (as first written): simple and uniform, but no game could have default-action rules, and one failure in a multi-seat game would end everyone's match.
- **Retrying the match a set number of times before a forfeit, configurable per tournament:** the deadline and the error budget already absorb flakiness; replaying would let a flaky player escape a losing match and waste the other players' work. Sporting practice, such as a chess game lost on time, lets the loss stand.
