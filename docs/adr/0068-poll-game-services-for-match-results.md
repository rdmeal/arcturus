---
type: adr
status: accepted
date: 2026-12-12
summary: The tournament runner polls each running match's result from its game service, one match at a time, and games never push results, so every runner-to-game call goes one way, game authors build no durable retries and send no token with results, and a lost match is caught at the next poll.
tags: [architecture, game-protocol]
---

# Poll game services for match results

## Context

A game service decides when a match is over ([Give game services ownership of their match state](./0002-give-game-services-ownership-of-match-state.md)), and the tournament runner needs the result to build standings ([Report every match result as a placement per seat](./0058-report-match-results-as-placements-per-seat.md)). Those ADRs describe the game reporting its result to the runner, which assumed the game pushes it.

A push has costs for every game author. The result must arrive even if the runner is briefly down, so the game needs a durable retry, such as an outbox or a job queue, in whatever language it is written in. Core games get that from graphile-worker ([Run background jobs with graphile-worker](./0012-run-background-jobs-with-graphile-worker.md)); outside authors build their own. The game also needs the runner's URL and network access to it, although games otherwise only call the player gateway ([Deliver decision requests through a player gateway](./0003-deliver-decision-requests-through-a-player-gateway.md)). The runner would gain a second audience for its API, which is otherwise private to the web frontend ([Keep the services' own APIs unversioned](./0037-keep-the-services-own-apis-unversioned.md)), and would need to check that a result really came from the game that ran the match.

The runner already calls each game: it fetches the manifest, and starts and cancels matches.

Arcturus runs at hobby scale: tens of matches running at once, not thousands.

## Decision

We will have the tournament runner poll game services for results. Games never push them.

- The game stores a match's result and serves it from `GET /get-match-result?matchId=…`, which answers that the match is still running, or that it completed with its result. An unknown match is `404`.
- The runner polls each running match from a graphile-worker job, at an interval set in the operator config (2 seconds by default), until it gets a result, the match is cancelled, or the maximum match duration passes.
- A `404` for a match the runner started is a match error ([Pause a tournament on a match error](./0060-pause-a-tournament-on-a-match-error.md)).

Where [Give game services ownership of their match state](./0002-give-game-services-ownership-of-match-state.md), [Report every match result as a placement per seat](./0058-report-match-results-as-placements-per-seat.md) and [Let the game decide what a player failure means](./0059-let-the-game-decide-what-a-player-failure-means.md) say the game reports its result, the runner now fetches it. Those ADRs otherwise stand.

## Consequences

- Every call between the runner and a game goes from the runner to the game. A game's only outbound calls are to the player gateway.
- Serving a result is the simplest thing a game author does: store it and answer one query. There are no outbound retries and no token to send.
- Durability lives in the runner, which already has a job queue.
- The runner trusts a result because it fetched it from the URL in the operator config, so results need no authentication of their own.
- A game that loses a match, for example after a crash, is caught at the next poll rather than when the maximum match duration passes.
- A result reaches the runner up to one poll interval late.
- The runner makes one request per running match per interval. That is trivial at hobby scale. If it ever matters, a query for several matches at once can be added within the major version, with the single-match query as the fallback.

## Alternatives considered

- **The game pushes its result, retried until it succeeds:** immediate, but every author must build durable retries, the game needs access to the runner, the runner's private API gains an audience that needs versioning and authentication, and a lost match is caught only by the maximum match duration.
- **A feed of results completed since a time, with the runner keeping track of its last poll:** one request per game, but results can be silently lost. Clocks differ between services, and a result committed after a poll can carry a timestamp from before it. A sequence number as the cursor has the same problem, because sequence values can commit out of order. Fixing it needs an overlap window and de-duplication in every game, a feed can't tell a running match from a lost one, and the game has to keep results for as long as the runner might be behind.
- **Polling, plus an optional "match finished" nudge from the game:** removes the delay, but brings back the game's need to reach the runner. It can be added later within the major version if the delay ever matters.
