---
type: adr
status: accepted
date: 2026-12-12
summary: Each game's stable ID is required in the operator config and absent from the game manifest, so only the operator can change it, a game that is down still has an ID, and two deployments of one game can run side by side.
tags: [architecture, game-protocol]
---

# Identify each game by an ID from the operator config

## Context

Game services are deployed by the operator and listed in the operator config ([Co-host game services and register players at runtime](./0005-co-host-game-services-and-register-players-at-runtime.md)). Each game also describes itself in its game manifest, which the tournament runner fetches from it.

Everything in the runner refers to a game by a stable ID: tournaments, matches, stored settings and the match token. Changing a game's ID orphans everything stored against the old one.

Either side could own the ID. The game author knows the game best, and an ID in the manifest would be the same on every installation. But the runner can only read a manifest while the game is up, and an author can change a manifest in any release.

## Decision

We will require each game's ID in the operator config, and leave it out of the game manifest. Each game's README suggests an ID for operators to use.

## Consequences

- Only the operator can change a game's ID, and only on purpose, so a game release can't orphan an installation's tournaments.
- A game that is unreachable still has a known ID, so the runner can show it as unavailable and keep its tournaments linked to it.
- An operator can run two deployments of one game side by side, such as `poker` and `poker-next`.
- Two installations may know the same game by different IDs. That doesn't matter, because installations never share data.
- Operators write one more line per game.

## Alternatives considered

- **An optional ID in the manifest, with a default when none is declared:** less for operators to write and the same everywhere, but a game that is down has no known ID, an author changing it in a release orphans an installation's tournaments, and a default derived from the game's URL or position in the config changes when the operator moves the service.
