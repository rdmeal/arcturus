---
type: adr
status: accepted
date: 2026-12-09
summary: Match errors are kept apart from player failures and never produce a result; transient failures of calls to a game service are retried automatically, while a permanent failure or a match passing its maximum duration pauses the tournament until the owner retries the match, voids it or cancels the tournament, because most permanent errors would fail every remaining match too.
tags: [architecture]
---

# Pause a tournament on a match error

## Context

A match can fail to complete for two quite different reasons. In a **player failure**, a player times out or uses up its error budget: the player is at fault, the platform worked, and the game ends the match with a result (see [Let the game decide what a player failure means](./0059-let-the-game-decide-what-a-player-failure-means.md)). In a **match error**, nobody playing is at fault: the game service is unreachable, rejects "start match" (for example, because a combination of game options is invalid), crashes, or reports a malformed result. If the two were handled alike, a player could lose because a game service was being redeployed.

The tournament runner calls game services from background jobs, which retry with backoff (see [Run background jobs with graphile-worker](./0012-run-background-jobs-with-graphile-worker.md)). That covers brief outages. It can't fix a failure that will happen every time, such as invalid options, which apply to every match in a stage, or a game that stays down.

The tournament runner also ends a match that passes its maximum match duration. When that happens it can't tell whose fault it was.

## Decision

We will treat match errors separately from player failures, and pause the tournament on one.

- **A match error never produces a result** and never counts in the standings.
- **Transient failures are retried automatically:** connection errors and `5xx` responses from the game service are retried by the job, with backoff.
- **A permanent failure is a match error:** a `4xx` response, a malformed result, or retries used up. So is a match passing its maximum match duration.
- **A match error pauses the tournament.** No new matches start; matches already running carry on and report their results.
- **The owner decides what happens next.** They can retry the match, which sends the game a fresh "start match". They can void it, so it counts as not played, where the tournament format allows: elimination can't, because someone has to advance. Or they can cancel the tournament.

## Consequences

- A player never loses because of a fault in a game service or the platform.
- A game that is down, or options it rejects, stop the tournament after one match rather than failing every remaining match.
- A tournament can't finish while a match error is waiting for its owner, so an owner who doesn't look holds it up.
- The tournament lifecycle needs a paused state beside draft, running, completed and cancelled. Only a match error pauses a tournament; owners can't pause by hand for now.
- Each format says whether it can carry on without a voided match.

## Alternatives considered

- **Carrying on with the other matches after a match error:** most permanent errors (bad options, a game that is down) would fail every remaining match the same way.
- **Treating a match error as a forfeit for one side, or a draw:** it would put a result in the standings that no play produced.
