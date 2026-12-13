---
type: ticket
status: ready
blocked-by: ["04", "05", "06"]
scopes: [tournament-runner]
---

# 11: Starting a tournament starts its matches on the game service

Part of [the spec](../spec.md); delivers user stories 2 (the development keys), 8 (at start) and 9.

## What to build

A user starts a draft tournament, and every one of its matches is started on the game service.

- **Start** moves a draft to running. It validates the tournament again against the game's current manifest; a failure is a `400` with zod's issue codes, and the tournament stays a draft.
- **The format releases the matches:** the round robin returns every match of the stage, which the runner stores with their seats and entrants.
- **Each match is started by a job**, which calls the game's start-match with the match ID, the seats and their player IDs, the stage's resolved game options, the match settings (the decision deadline and the error budget), and a match token. Connection errors and `5xx` are retried.
- **The match token** is an Ed25519 JWT the runner signs with a private key from its environment: the match, the game, the roster, the game's private URL from the operator config, and an expiry from the maximum match duration. A development-only key pair is committed: the private key in the runner's development env file, the public key in the gateway's.

## Acceptance criteria

- [ ] Starting a draft returns it running, and the game receives one start-match per match of the round robin.
- [ ] Each start-match carries the seats, the resolved game options, and the decision deadline and error budget, and parses with the game protocol's schema.
- [ ] The match token verifies with the development public key, and carries the match, the game, the roster, the game's URL and an expiry from the maximum match duration.
- [ ] A tournament whose values the game's current manifest rejects stays a draft, with a `400` carrying zod's issue codes.
- [ ] Starting a tournament that isn't a draft is a `409` problem.
- [ ] A start-match failing with a `5xx` is retried.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Sign a match token with the roster and the game's callback URL](../../../../docs/adr/0070-sign-a-match-token-with-the-roster-and-callback-url.md), [Generate each stage's matches from the results so far](../../../../docs/adr/0062-generate-each-stages-matches-from-the-results-so-far.md), [Run background jobs with graphile-worker](../../../../docs/adr/0012-run-background-jobs-with-graphile-worker.md) and [Trace each decision through jobs as its own trace](../../../../docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md) (a match start opens a new trace).
- A start-match that keeps failing, or answers a `4xx`, is a match error, which is out of scope: the job gives up, a known gap.
