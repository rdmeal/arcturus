---
type: spec
status: in-progress
scopes: [arcturus, tournament-runner, player-gateway, rock-paper-scissors]
created: 2026-12-12
---

# Walking skeleton

## Problem

Arcturus can't run a tournament yet. The game protocol and the player protocol exist only as ADRs, the tournament runner and the player gateway don't exist, and there is no game to play. Every pattern's exemplar is still in a temporary example service.

The parts that are hardest to change later have never met: a match token signed by the runner and checked by the gateway, a decision request travelling from a game service through the gateway to a player and back as a decision outcome, the runner polling results and turning them into standings. A design problem in any of them found after the platform has grown around it would mean reworking every service at once.

## Solution

An operator starts the local stack and a user creates and runs a round robin tournament of rock-paper-scissors between house agents through the tournament runner's API, with no UI yet. The tournament plays every match and completes with standings.

- **The protocols are packages.** The game protocol and the player protocol each have a package of zod schemas and route values that both sides implement, with a committed OpenAPI document that CI keeps current. Rock-paper-scissors' game contract is a package its service and agents share.
- **Rock-paper-scissors is a game service.** It serves its game manifest, starts, cancels and plays matches, sends a decision request to each seat every round through the player gateway, re-requests an illegal action with feedback until the error budget runs out, forfeits a seat on a player failure, and serves each match's result.
- **Four house agents play it:** `random`, `counter` (beats the opponent's last action), `constant` (repeats its first action) and `cycle` (rock, paper, scissors in turn, from a random start). They are served by one agents service, at a path each, work out their next action from the match history alone, and verify the signature on every request.
- **The player gateway delivers decision requests.** It checks the match token, delivers only to seats in its roster, looks the player up on the runner, signs each delivery, retries transient failures until the decision deadline, and returns an action, a timeout or an invalid response to the game.
- **The tournament runner runs tournaments.** It reads the operator config, fetches and stores game manifests, offers the house agents as players, resolves settings from one chain of defaults, creates and starts round robin tournaments, starts each match with a match token, polls each running match's result, and turns results into standings.
- **The auth seam is in place.** A fixed local user owns every tournament a user creates, so adding real users later doesn't mean adding owners to existing rows.
- **System tests run the real services together**, and one plays a whole tournament.
- **The example service is deleted**, and each pattern's exemplar moves to a real slice.

## User stories

1. As an operator, I want to list each game service and house agent in one JSONC operator config, with every secret coming from the environment, so that I can comment my config and keep secrets out of the file.
2. As an operator, I want the local stack to run straight after a clone, with a committed development operator config and development keys, so that I can try Arcturus without any setup.
3. As a user, I want to list the games I can run tournaments of, each marked unavailable when its manifest can't be fetched or isn't valid, so that I don't set up a tournament nobody can play.
4. As a user, I want to list the players I can enter in a game's tournament, so that I can choose entrants. In this spec these are the house agents for that game.
5. As a user, I want to see a game's default game options and match settings, with where each value comes from (the game, the operator config or the built-in value), so that I know what I'm changing when I override one.
6. As a user, I want to create a draft round robin tournament with its entrants, game options, match settings and format options, so that I can set it up before it runs.
7. As a user, I want to enter the same player more than once, so that a house agent can play itself.
8. As a user, I want an invalid tournament to be rejected with a `400` whose issues carry zod's codes, at create and again at start against the game's current manifest, so that the frontend can show what is wrong and a tournament never starts with values its game rejects.
9. As a user, I want to start a draft tournament, so that its matches are played.
10. As a user, I want to see a tournament's status, its matches with their results, and its standings, so that I can follow it and see who won.
11. As a user, I want the standings ranked by points, then head-to-head points among the tied entrants, then wins, then total score, with entrants still tied sharing a place, so that the ranking is fair and predictable.
12. As a user, I want a player that times out, or gives invalid responses until its error budget runs out, to forfeit its match, so that a broken player can't stall a tournament.
13. As a player, I want an illegal action re-requested with what was wrong with it, so that I can correct it within my error budget.
14. As a player, I want every decision request signed with my player secret, so that I can tell it came from this installation's player gateway.
15. As a game author, I want the game protocol's OpenAPI document, and a guide to the rules it can't express, so that I can write a game service in any language.
16. As a player author, I want rock-paper-scissors' game rules and game contract documented, so that I can write a player for it.
17. As a contributor, I want one command that plays a tournament across the real services, so that I know they work together before I open a pull request.
18. As a contributor, I want each pattern's exemplar in a real slice, so that I copy real code, not a toy.

## Decisions

The protocols:

- [Write the protocols in zod and publish the generated OpenAPI document](../../../docs/adr/0064-write-the-protocols-in-zod-and-publish-generated-openapi.md): one package per protocol, the game protocol importing the pieces it shares with the player protocol, never the reverse.
- [Generate OpenAPI documents with `@hono/zod-openapi`](../../../docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md): this spec waits for [the OpenAPI spec](../openapi-and-api-page/spec.md)'s tickets 01 (the spike) and 02 (every route a `createRoute`), because the spike could reverse this ADR. Its Scalar page is not needed first.
- [Version the game protocol by major version from its first publication](../../../docs/adr/0065-version-the-game-protocol-by-major-version.md) and [Version the player protocol by major version, declared when a player is registered](../../../docs/adr/0075-version-the-player-protocol-by-major-declared-at-registration.md): both start at major `1`. House agents are major `1`.
- [Give protocol endpoints the services' task-based paths](../../../docs/adr/0066-give-protocol-endpoints-task-based-paths.md) and [Let a service with one capability leave out areas](../../../docs/adr/0067-let-a-service-with-one-capability-leave-out-areas.md): the game service and the agents service are flat.
- [Give each core game a contract package its service and agents share](../../../docs/adr/0081-give-each-core-game-a-shared-contract-package.md).

Games and players:

- [Give game services ownership of their match state](../../../docs/adr/0002-give-game-services-ownership-of-match-state.md), [Let the game decide what a player failure means](../../../docs/adr/0059-let-the-game-decide-what-a-player-failure-means.md) and [Report every match result as a placement per seat](../../../docs/adr/0058-report-match-results-as-placements-per-seat.md).
- [Have games default option keys missing from start match](../../../docs/adr/0074-have-games-default-option-keys-missing-from-start-match.md).
- [Deliver decision requests through a separate player gateway](../../../docs/adr/0003-deliver-decision-requests-through-a-player-gateway.md), [Classify each player response as an action, a retry or an invalid response](../../../docs/adr/0076-classify-player-responses-as-action-retry-or-invalid.md) and [Sign requests to players with Standard Webhooks, keyed by one player secret](../../../docs/adr/0078-sign-requests-to-players-with-standard-webhooks.md): house agents' secrets come from the environment, so signing needs no player registration.
- [Sign a match token with the roster and the game's callback URL](../../../docs/adr/0070-sign-a-match-token-with-the-roster-and-callback-url.md): the gateway reads the runner's public key from its environment, and a development-only key pair is committed in the two services' development env files.
- [Trace each decision through jobs as its own trace](../../../docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md) and [Ignore trace context from players](../../../docs/adr/0044-ignore-trace-context-from-players.md): the gateway sends `traceparent` to players.

The tournament runner:

- [Co-host game services with the platform and register players at runtime](../../../docs/adr/0005-co-host-game-services-and-register-players-at-runtime.md), [Identify each game by an ID from the operator config](../../../docs/adr/0069-identify-each-game-by-an-id-from-the-operator-config.md) and [Write the operator config in JSONC](../../../docs/adr/0079-write-the-operator-config-in-jsonc.md).
- [Run each tournament as a sequence of stages](../../../docs/adr/0061-run-each-tournament-as-a-sequence-of-stages.md), [Generate each stage's matches from the results so far](../../../docs/adr/0062-generate-each-stages-matches-from-the-results-so-far.md) and [Store tournament settings complete, with per-stage overrides](../../../docs/adr/0063-store-tournament-settings-complete-with-per-stage-overrides.md): every tournament has one stage, and the merge of stage overrides is built even though the API doesn't expose overrides yet.
- [Poll game services for match results](../../../docs/adr/0068-poll-game-services-for-match-results.md): the poll interval comes from the operator config.
- [Keep the services' own APIs unversioned](../../../docs/adr/0037-keep-the-services-own-apis-unversioned.md) and [Give validation issues zod's own codes for the client to translate](../../../docs/adr/0053-give-validation-issues-zods-codes-to-translate.md).

Testing:

- [Test services mostly through their API, in-process](../../../docs/adr/0032-test-services-through-their-api.md), [Test protocol contracts with shared schemas and end-to-end tests](../../../docs/adr/0073-test-protocol-contracts-with-shared-schemas-and-e2e-tests.md) and [Test the services together with system tests run as child processes](../../../docs/adr/0080-test-the-services-together-with-system-tests.md).

Decisions below the ADR bar:

- **Round robin, two seats only:** pairing by the circle method, with a bye (no match, no points) for one entrant each tournament round when the count is odd. Seats balance within a leg, and every pair swaps seats in each new leg. Every match of the stage is released at once; tournament rounds only order them for display. A placement of 1 alone is a win, 1 shared a draw, 2 a loss, and a forfeited seat always scores `lossPoints`. The tie-break chain is fixed (story 11). Round robin supports any game whose allowed player counts include 2. It is a module of the runner, not a package.
- **Format options:** `winPoints`, `drawPoints` and `lossPoints` (integers from 0 to 100, default 3, 1 and 0, with win ≥ draw ≥ loss) and `legs` (1 to 10, default 1). Fixed limits are enough for now and easy to change.
- **Built-in match settings:** a decision deadline of 30 seconds, an error budget of 3 and a maximum match duration of 3600 seconds, the last level of the chain of defaults.
- **The create-tournament request is flat:** the format and its options at the top level, and the runner creates the single stage. The runner's API is unversioned, so a `stages` array can replace it cheaply.
- **The runner's API in this spec:** list games, get a game's defaults with their sources, list the players a user can enter, create a draft tournament, start it, and get it with its matches and standings. Drafts can't be edited or deleted yet; that comes with the UI.
- **Entrants have their own identity**, apart from their player, and the standings label each one, so the same player can be entered twice.
- **A fixed local user and owner columns:** a middleware supplies one fixed user, and tournaments have an owner from their first migration. Ownership checks wait for real users.
- **Rock-paper-scissors:** one game option, `rounds` (1 to 99, default 3), every round played with no early finish. Placement by rounds won, the score is the rounds won, and ties are possible. Any player failure forfeits that seat, and both seats when both fail on the same decision. No replay page and no suggested match settings. Its game contract (one decision, `choose`; the action a bare `"rock"`, `"paper"` or `"scissors"`; the round being decided and the scores in the state; finished rounds with both seats' actions and the winner in the history) is written in its contract package and its docs.
- **House agents are stateless:** each works out its next action from the history and its seat, with no database.
- **The game service implements every endpoint of game protocol v1, `cancel-match` included,** although the runner first calls it in the spec for match errors and the tournament lifecycle.
- **Malformed results:** the runner validates each result against the game's stored manifest. Until match errors are handled, a malformed result is logged and the runner stops polling that match.
- **Docs:** this spec writes the game-author guide, and rock-paper-scissors' game rules (for users) and game contract (for authors). The player-author guide comes with the spec for players, which adds most of what it has to say.

## Testing

Three boundaries prove the feature:

- **Each service's own HTTP API**, in-process, with its neighbours faked by MSW from the protocol packages' schemas and route values. Detailed behaviour is proven here:
  - **the tournament runner:** reading the operator config, games and their availability, the defaults with their sources, creating and starting tournaments, validation at create and at start with zod's issue codes, starting matches with a match token, polling results, rejecting a malformed result, and standings;
  - **the player gateway:** `401` for a missing, invalid or expired match token, `422` for a seat outside the roster, signed deliveries, the classification of each player response, retries until the deadline, a timeout sent at the deadline, a request already past its deadline answered with a timeout at once, and a repeated request ID treated as the same request;
  - **the game service:** its manifest, starting and cancelling a match idempotently, `422` for invalid game options, rounds resolved from both seats' actions, an illegal action re-requested with feedback until the error budget runs out, forfeits, a late or repeated decision outcome answered `204` and ignored, and `404` for an unknown match's result;
  - **the agents service:** each strategy's choice from a given history, and a request with a bad signature refused.
- **The round robin format**, as pure domain logic, with unit tests: odd entrant counts and byes, two legs, seat balance, a double forfeit, a three-way tie on points broken head to head, and a tie left shared.
- **One system test**, following the [system test pattern](../../../docs/patterns/system-test.md): a round robin between the four house agents completes, and its standings rank every entrant.

The skeleton also checks what has only been proven in the example service so far:

- that the services start from their real commands and run jobs across processes, which the system test shows on every run;
- that chaining each slice's route keeps the typed client working without slowing the type checker, in the runner's tickets;
- what a fresh database per test costs once a service has many tests, in the runner's tickets;
- that one decision is traced end to end, from the game service through the gateway to a house agent and back, in local Grafana, checked by hand in the ticket that plays the first match.

## Known gaps

The skeleton accepts these, each closed later:

- **A failing game service:** a call that keeps failing is retried until its job gives up, and its match then stays running. Match errors close this.
- **Calls between services are unauthenticated:** from the gateway to the runner, and from the runner to game services, protected only by the private network. Users, ownership and auth close this.
- **No ownership checks:** the fixed local user owns everything. Real users close this.
- **No limits on deliveries** per player or per host. [An idea](../../ideas/limit-deliveries-per-player-and-host.md) covers it.
- **No guard against requests to private addresses:** safe only because every player in this spec is a house agent, which is exempt anyway. The spec for players adds the guard before any user-supplied URL.

## Out of scope

- **Players registered by users**, their player secrets, the guard against requests to private addresses, reply later, and the decision log: the spec for players.
- **Match errors and the tournament lifecycle** beyond draft, running and completed: pausing, retrying and voiding a match, cancelling a tournament, and the maximum match duration's backstop. The spec for match errors and the tournament lifecycle.
- **Real users, ownership checks and row-level security:** the auth batch.
- **The web frontend**, and E2E tests through it.
- **Tournament formats other than round robin**, matches with more than two seats, and tournaments with more than one stage. Single elimination is [an idea](../../ideas/run-single-elimination-tournaments.md).
- **Withdrawing entrants:** [an idea](../../ideas/let-owners-withdraw-entrants.md).
- **A conformance check for game services** and a game SDK: ideas.
- **Publishing the protocol and contract packages to npm:** packaging and release.

## Open questions

- **How a system test calls the tournament runner's own API.** The runner's API isn't a protocol, so it has no shared package, and a system test imports no service code. The choice is between plain requests parsed with the test's own schemas and allowing a type-only import of the runner's app type for the typed client. Settle it when the system-test ticket is planned.
