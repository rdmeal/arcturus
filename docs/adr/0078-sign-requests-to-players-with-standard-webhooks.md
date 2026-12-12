---
type: adr
status: accepted
date: 2026-12-12
summary: The player gateway signs every decision request with Standard Webhooks' HMAC, keyed by a per-player secret the tournament runner issues and stores readable, and a player presents the same secret when it replies later, so authors verify with an off-the-shelf library in any language and handle only one secret.
tags: [architecture, player-protocol, security]
---

# Sign requests to players with Standard Webhooks, keyed by one player secret

## Context

A player's endpoint is reachable by anyone who knows its URL, so a player can't tell a decision request from the platform from a forged one. The earlier design left signing outgoing requests optional.

Players can also call the platform. A player that replies later submits its action to a public gateway endpoint, and the gateway has to know the submission comes from the player the request was for. The single-use, random request ID helps, but it travels in every decision request, so it isn't enough on its own.

Players are written in any language. Whatever the platform asks of their authors has to be easy to implement correctly everywhere. Hand-rolled HMAC schemes are a common source of mistakes: canonicalising the body, comparing in constant time, rejecting replays.

[Standard Webhooks](https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md) is a published specification for signing HTTP callbacks. It sends `webhook-id`, `webhook-timestamp` and `webhook-signature` headers, with HMAC-SHA256 over the ID, the timestamp and the raw body, and a `whsec_`-prefixed secret. As of December 2026, it has verifier libraries in about ten languages.

## Decision

We will sign every decision request to a player with Standard Webhooks, keyed by one secret per player.

- **The tournament runner issues a player secret** when a player is registered, in Standard Webhooks' `whsec_` format. It is shown to the owner once and can be rotated.
- **The runner stores it readable**, because HMAC signing needs the secret itself. Only the gateway's lookup of a player returns it again; the runner's API shows only whether a secret exists and when it was created, and logs redact it.
- **The gateway signs every decision request** with the symmetric scheme, using the request ID as `webhook-id`. Players SHOULD verify the signature; it isn't required.
- **A player that replies later presents the same secret** as `Authorization: Bearer` when it submits its action.
- **A house agent's secret comes from the environment**, not from the operator config.

## Consequences

- Player authors verify requests with an existing library, in most languages, and get replay protection from the timestamp.
- Each player has one secret to store. A service hosting many players stores one for each, and uses the right one when it replies later.
- A leaked secret lets someone forge requests to that player and submit its replies. Rotating it is the remedy, and it takes effect on the gateway's next lookup, since the lookup isn't cached.
- The runner holds secrets it could hash if they were only presented, not used for signing. Encrypting them at rest can come later.
- The signature covers the raw body, so a player has to verify before parsing the JSON. The guide for player authors has to say so.

## Alternatives considered

- **Unsigned requests:** players couldn't tell the platform from anyone else.
- **A plain bearer secret on every request to the player:** simpler, but it sends the secret with every request and protects nothing over plain HTTP.
- **A hand-rolled HMAC scheme:** every author would reimplement it, with the usual mistakes.
- **One secret for each direction:** limits what a single leak exposes, but doubles what every author handles.
