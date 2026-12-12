---
type: adr
status: accepted
date: 2026-12-12
summary: The player gateway retries only transient failures (connection errors, the delivery attempt timeout, 5xx, 408, 429) until the decision deadline, treats 202 as reply later, and reports anything else to the game as an invalid response that counts against the error budget, so a broken player forfeits quickly and the delivery attempt timeout is gateway config rather than a match setting.
tags: [architecture, player-protocol]
---

# Classify each player response as an action, a retry or an invalid response

## Context

The player gateway delivers decision requests to players' endpoints ([Deliver decision requests through a player gateway](./0003-deliver-decision-requests-through-a-player-gateway.md)). Players are untrusted, written by anyone, and may be LLM-based agents that answer wrongly some of the time. A player can answer with its action straight away, or acknowledge the request and reply later, which suits human players and slow agents.

The game service decides what a player failure means ([Let the game decide what a player failure means](./0059-let-the-game-decide-what-a-player-failure-means.md)). It counts the error budget, and the gateway reports every decision outcome to it: an action, a timeout, or a response the gateway rejected as malformed.

Every possible HTTP response from a player has to land in one of those outcomes, or in a retry. The earlier design said only that a `4xx` "is a failure without retrying", without saying which failure. Two pulls compete. Retrying too much makes a broken player wait out every deadline, which slows tournaments. Retrying too little forfeits a player for a network blip.

A decision request is delivered in one or more delivery attempts, each with its own timeout. Agents built on LLMs can take tens of seconds per answer, which once suggested making that timeout a match setting.

## Decision

We will classify each response to a delivery attempt as follows:

- **`200` with a valid body** (`{ "action": … }`) is the action, sent to the game.
- **`202`** means the player will reply later. Delivery succeeded, so retries stop, and the gateway waits for the player to submit its action before the deadline.
- **Transient failures are retried with backoff until the deadline:** connection errors, the delivery attempt timeout, `5xx`, `408` and `429`. A `Retry-After` is honoured when it is sooner than the deadline.
- **Anything else is an invalid response, with no retry:** any other `2xx`, every `3xx` (redirects are never followed), any other `4xx`, a `200` whose body is malformed or too large, and an address the gateway refuses to contact. The game receives `{ type: "invalid-response", message }`, and it counts against the error budget like an illegal action.
- **No action by the deadline is a timeout**, reported to the game.
- **The delivery attempt timeout is gateway config** (10 s by default), capped by the time left before the deadline. A player that needs longer replies later.

## Consequences

- A player that rejects or garbles every request uses up its error budget in a few quick re-requests and forfeits, rather than waiting out a deadline each time.
- A player that is briefly down or overloaded is retried, and loses nothing unless it stays down past the deadline.
- Retries exhausted and the deadline passing are the same event, so there is one timeout path.
- Match settings stay at three (decision deadline, error budget, maximum match duration). Slow agents use the reply-later path, which is already needed for human players.
- Player authors must answer `200` or `202` deliberately. A web framework's default `204`, or a redirect to a canonical URL, counts as an invalid response. The guide for player authors has to say so.
- The game feeds an invalid response back to the player in its re-request, with the gateway's message, so a stateless player can correct itself.

## Alternatives considered

- **A `4xx` as an immediate player failure:** skips the error budget the game owns, so one bad reply from an LLM player would end its match.
- **Retrying every failure until the deadline:** a player that rejects every request would wait out every deadline.
- **The delivery attempt timeout as a match setting, per game or per tournament:** another setting for every tournament, which reply-later already makes unnecessary.
