---
type: adr
status: accepted
date: 2026-12-12
summary: For each match the tournament runner signs an Ed25519 JWT carrying the roster and the game's URL, which the game passes to the player gateway without reading it; the gateway delivers only to seats in the roster and calls back only to that URL, so it keeps no match state and game authors need no JWT library.
tags: [architecture, game-protocol, security]
---

# Sign a match token with the roster and the game's callback URL

## Context

A game service sends decision requests to the player gateway, addressed by match and seat, and the gateway calls the game back with each decision outcome ([Deliver decision requests through a player gateway](./0003-deliver-decision-requests-through-a-player-gateway.md)). The gateway has to know which players are in a match, so that a buggy game can't send requests to arbitrary players, and where to call each game back. Only the tournament runner knows either: it owns the player registry and the operator config, and it starts the match.

Game services are trusted and sit on a private network ([Co-host game services and register players at runtime](./0005-co-host-game-services-and-register-players-at-runtime.md)), so authentication between them can be simple. Some gaps are accepted because of that:

- anything that can reach a game service can start a match on it;
- the gateway's callbacks to a game are protected only by network isolation;
- a cancelled match's token stays valid until it expires.

Games may be written in any language, so anything they must do with a token should be as small as possible.

## Decision

We will have the tournament runner sign a match token for every match, and give it to the game service in the start match call.

- **It is a JWT signed with Ed25519.** Only the runner can issue one; other services can only verify it.
- **Its claims are the match, the game's ID, the roster (seat to player ID), the game's base URL, and an expiry** taken from the maximum match duration.
- **The game sends it, as a bearer token, with every decision request to the gateway.** Games treat it as opaque and never verify it.
- **The gateway verifies it, delivers only to seats in its roster, and calls back only to its game URL.**

The accepted gaps above stand.

## Consequences

- The gateway needs no call from the runner per match, and keeps no match state of its own: each request carries what it needs, signed.
- A game can address only the players in its own match, and its callbacks can't be redirected elsewhere, since the game can't change a signed claim.
- The gateway doesn't duplicate the operator config to find each game's URL.
- Game authors pass a string along, so they need no JWT library or keys.
- Player IDs travel in the token, which games can decode. That is fine, because player IDs aren't secret; player endpoints stay with the gateway.
- The runner holds a signing key, which comes from the environment rather than the operator config, and the gateway needs its public key.
- Results need no token, because the runner fetches them itself (see [Poll game services for match results](./0068-poll-game-services-for-match-results.md)).

## Alternatives considered

- **An opaque random token that the runner registers with the gateway, with the roster:** simpler to understand, but it needs a runner-to-gateway call per match, and the gateway has to store match state.
- **The gateway reads game URLs from the operator config:** duplicates the runner's configuration in a second service.
- **The game sends its callback URL with each decision request:** the gateway would just have to trust it.
