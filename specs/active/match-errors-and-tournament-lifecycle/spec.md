---
type: spec
status: ready
scopes: [arcturus, tournament-runner]
created: 2026-12-12
---

# Match errors and the tournament lifecycle

## Problem

After the [walking skeleton](../walking-skeleton/spec.md), a tournament only goes from draft to running to completed. When a game service fails, nothing takes charge: a call that keeps failing is retried until its job gives up, a malformed result is only logged, and the match stays running forever, so the tournament can never complete. A game that never finishes a match is never caught. A user who wants to stop a tournament can't, and a user whose tournament is stuck can't tell why.

Player failures are already handled by the game, as forfeits. What is missing is the other kind of failure, where nobody playing is at fault.

## Solution

A match error stops a tournament safely, tells its owner why, and lets them decide what happens next.

- **Calls to game services are classified:** transient failures are retried, and permanent ones become match errors, recorded with their reason.
- **A match error pauses the tournament.** No new matches start, and matches already running carry on and count.
- **The owner deals with it:** they retry the match, which starts it again on the game service under a new match ID, or void it, so it is never played or scored. Once no match error is outstanding, the tournament resumes by itself.
- **The maximum match duration is enforced:** a match still running when it passes is cancelled on the game service and becomes a match error.
- **An owner can cancel a tournament** at any point before it completes. Running matches are cancelled on the game service, and the standings so far stay visible.

This closes the walking skeleton's first known gap: a failing game service and a malformed result now pause the tournament instead of leaving a match running.

## User stories

1. As a user, I want a game service's brief failure (a connection error or a `5xx`) retried automatically, so that a blip doesn't stop my tournament.
2. As a user, I want a game service rejecting a match (a `4xx` from start match), losing it (a `404` when its result is polled), returning a malformed result, or failing until retries are used up to be a match error, so that a fault nobody playing is responsible for never decides a match.
3. As a user, I want my tournament paused on a match error, with no new matches started while matches already running carry on and count, so that a game that is down doesn't fail every remaining match.
4. As a user, I want to see why a match failed (the status code and problem details from the game service, or that it passed its maximum match duration), so that I can decide whether to retry it.
5. As a user, I want to retry an errored match, so that it is played again once the problem is fixed. The game service gets a fresh start match under a new match ID, and the errored match is kept, marked as replaced.
6. As a user, I want to void an errored match, so that my tournament can carry on without it. A voided match is never played or scored, and only a tournament format that can carry on without the match allows it; round robin does.
7. As a user, I want my tournament to resume by itself once I have retried or voided its last outstanding match error, so that I don't need a separate step.
8. As a user, I want a match that runs past its maximum match duration ended as a match error, with the game service told to cancel it, so that a game that never finishes can't hold up my tournament forever.
9. As a user, I want to cancel a draft, running or paused tournament, with its running matches cancelled on the game service and the standings so far kept, so that I can stop a tournament I no longer want.
10. As a user, I want a result that arrives for a match the tournament runner has already ended to be ignored, so that a cancelled or timed-out match never changes the standings.
11. As a user, I want retrying, voiding or cancelling in a status that doesn't allow it to be refused with a `409`, so that I can't act on a match or tournament that has moved on.
12. As a contributor, I want system tests that prove these cases across the real services with a game service that misbehaves on purpose, so that the runner's handling holds end to end.

## Decisions

- [Pause a tournament on a match error](../../../docs/adr/0060-pause-a-tournament-on-a-match-error.md): the whole feature.
- [Let the game decide what a player failure means](../../../docs/adr/0059-let-the-game-decide-what-a-player-failure-means.md): the maximum match duration is the platform's only backstop, and the only way the runner ends a match by itself.
- [Poll game services for match results](../../../docs/adr/0068-poll-game-services-for-match-results.md): polling stops at a result, at cancel, or at the maximum match duration; a `404` for a match the runner started is a match error.
- [Generate each stage's matches from the results so far](../../../docs/adr/0062-generate-each-stages-matches-from-the-results-so-far.md): each format says whether it can carry on without a voided match.
- [Give game services ownership of their match state](../../../docs/adr/0002-give-game-services-ownership-of-match-state.md): start match is idempotent on the match ID, which is why a retry needs a new one.
- The [tournament runner's glossary](../../../services/tournament-runner/docs/GLOSSARY.md) defines **Tournament status** and **Voided match**.

Decisions below the ADR bar:

- **Any `4xx` from a game service is permanent, and any `5xx` or connection error transient,** whatever the body. A problem-details body is stored as the match error's reason.
- **A retry starts a new match with a new match ID**, because start match is idempotent on the match ID and the game may still hold state for the old one. The errored match is kept, marked as replaced, so the history of what happened stays visible.
- **Resuming is automatic:** retrying or voiding the last outstanding match error resumes the tournament, with no resume command.
- **The maximum match duration is enforced by a job** queued, when the match starts, to run when the duration passes. It does nothing if the match already has a result.
- **Retries used up are a match error.** After its last attempt a job just stops, so the work that calls the game service records the match error itself before giving up. How a job knows it is on its last attempt is settled when the work is planned.
- **Cancelling** is allowed from draft, running and paused. A cancelled tournament keeps its standings so far, and no further result changes them.
- **Wrong status is a `409`:** retrying or voiding a match that has no outstanding match error, or cancelling a tournament that is completed or already cancelled.

## Testing

Two boundaries prove the feature:

- **The tournament runner's HTTP API**, in-process, with game services faked by MSW from the game protocol package. Detailed behaviour is proven here:
  - start match, cancel match and result polling each retried on a `5xx` or a connection error, and a match error on a `4xx`;
  - a `404` for a started match's result, and a malformed result, each a match error with its reason;
  - retries used up recorded as a match error;
  - the tournament paused, no new match started while paused, and a running match's result still counting;
  - retry starting a new match under a new match ID, with the errored match marked as replaced;
  - void completing a round robin without the voided match in the standings;
  - resuming once the last outstanding match error is dealt with, and not before;
  - the maximum match duration sending cancel match and recording a match error, and a later result ignored;
  - cancel from each allowed status, with cancel match sent for every running match and the standings kept;
  - every `409`.
- **System tests**, following the [system test pattern](../../../docs/patterns/system-test.md), with the stub game it describes added to the harness:
  1. start match answers `422`: the tournament pauses; retrying after the stub game recovers completes it, with a new match ID;
  2. voiding the errored match completes the tournament without it;
  3. polling a started match gets `404`: a match error;
  4. the maximum match duration passes: the stub game receives cancel match, and the match is a match error;
  5. cancelling a running tournament sends cancel match for its running matches, and the standings so far stay visible.

## Out of scope

- **Pausing a tournament by hand:** only a match error pauses one.
- **Formats that can't carry on without a voided match:** round robin is the only format, and it can. [Single elimination](../../ideas/run-single-elimination-tournaments.md) brings the first that can't.
- **Telling an owner that their tournament has paused**, other than through its status.
- **Withdrawing entrants:** [an idea](../../ideas/let-owners-withdraw-entrants.md).
- **A replay page's `404` until a match finishes:** it waits for a game with a replay page.
