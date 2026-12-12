---
type: ticket
status: ready
blocked-by: ["04", "07"]
scopes: [arcturus, player-gateway, tournament-runner]
---

# 09: The player gateway delivers a decision request to a house agent and returns the action

Part of [the spec](../spec.md); delivers user story 14 (signing).

## What to build

The player gateway exists and carries a decision request from a game service to a house agent, and the action back.

- **Request decision** accepts a game's decision request with its match token. A missing, invalid or expired token is a `401`, a seat outside the token's roster is a `422`, and a malformed body is a `400`, each with problem details. A valid request is answered `202`, and a repeated request ID is the same request.
- **The player is looked up** once per decision request on the tournament runner, through a new endpoint that returns a player's URL, player secret, protocol major and whether it is a house agent. For a house agent, the secret comes from the environment variable the operator config names.
- **Delivery** posts the envelope (what the game sent, plus the protocol version, the player ID from the roster and the game ID from the token) to the player's URL exactly, signed with Standard Webhooks headers whose message ID is the request ID, and with `traceparent`. The match token is never passed on.
- **The action** from a `200` reply is sent to the token's game URL as a decision outcome, by a job that retries connection errors and `5xx` until the token expires.
- The gateway reads the runner's public key from its environment, and its own settings (the delivery attempt timeout, the worker concurrency) from environment variables.

## Acceptance criteria

- [ ] A decision request with a valid token is answered `202`, and the player receives the envelope with the player ID, the game ID and protocol version `1`, and without the match token.
- [ ] The delivery's Standard Webhooks signature verifies with the player's secret, and its message ID is the request ID.
- [ ] The player's action reaches the game's URL from the token as an action decision outcome.
- [ ] A missing, invalid or expired token is a `401`, a seat outside the roster is a `422`, and a malformed body is a `400`.
- [ ] The same request ID sent twice is delivered once.
- [ ] The runner's player lookup returns a house agent's URL, secret, major and house-agent flag, and `404` for an unknown player.
- [ ] A failing call to the game is retried, and given up once the token has expired.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Deliver decision requests through a separate player gateway](../../../../docs/adr/0003-deliver-decision-requests-through-a-player-gateway.md), [Sign a match token with the roster and the game's callback URL](../../../../docs/adr/0070-sign-a-match-token-with-the-roster-and-callback-url.md), [Sign requests to players with Standard Webhooks, keyed by one player secret](../../../../docs/adr/0078-sign-requests-to-players-with-standard-webhooks.md), [Trace each decision through jobs as its own trace](../../../../docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md) and [Ignore trace context from players](../../../../docs/adr/0044-ignore-trace-context-from-players.md).
- Tests sign their own match tokens with a test key pair. Players and the runner are faked with MSW. The player lookup is unauthenticated, a known gap. The gateway is a new service: add it to the codebase guide.
