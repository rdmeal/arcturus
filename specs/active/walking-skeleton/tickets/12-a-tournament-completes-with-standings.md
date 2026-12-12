---
type: ticket
status: ready
blocked-by: ["11"]
scopes: [tournament-runner]
---

# 12: A tournament completes with standings

Part of [the spec](../spec.md); delivers user stories 10 and 11.

## What to build

A running tournament finishes by itself, and a user can see who won.

- **Results are polled** by a job per running match, at the interval from the operator config, from the game's get-match-result, until the match has a result.
- **Each result is validated** against the game's stored manifest: every seat once, placements in standard competition ranking, forfeited seats below every other seat and tied with each other, a score on every seat exactly when the manifest says results carry scores, and ties only when the game can tie (or for a double forfeit). A malformed result is logged and polling for that match stops.
- **The format turns results into standings**, and the tournament is completed once the stage is complete.
- **Getting a tournament** shows its status, its matches with their seats, entrants and results, and its standings.

## Acceptance criteria

- [ ] A running match's result is fetched by polling and stored, and the match shows it.
- [ ] Once every match has a result, the tournament is completed, and its standings rank every entrant by the round robin's rules.
- [ ] A forfeited seat counts as a loss in the standings.
- [ ] A result that breaks each validation rule in turn is logged, not stored, and its match is no longer polled.
- [ ] Polling stops once a match has a result.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Poll game services for match results](../../../../docs/adr/0068-poll-game-services-for-match-results.md) and [Report every match result as a placement per seat](../../../../docs/adr/0058-report-match-results-as-placements-per-seat.md).
- A `404` for a match the runner started, and the maximum match duration passing, are match errors, which are out of scope.
