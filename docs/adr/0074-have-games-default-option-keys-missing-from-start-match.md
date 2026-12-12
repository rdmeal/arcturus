---
type: adr
status: accepted
date: 2026-12-12
summary: A game service applies its own default for any game option key missing from start match, and the tournament runner never back-fills keys a game added after a tournament was created, so tournaments created before a game gained an option keep working, running ones included.
tags: [architecture, game-protocol]
---

# Have games default option keys missing from start match

## Context

A game defines its game options in its manifest, each with a required default, and the tournament runner sends a stage's values with every start match. The runner stores those values complete when a tournament is created or updated, every key included, so that every match in a stage gets the same values ([Store tournament settings complete, with per-stage overrides](./0063-store-tournament-settings-complete-with-per-stage-overrides.md)).

Games change between deployments. A game may add an option while tournaments created before it are still in draft or running. Their stored values don't have the new key.

Someone has to fill it in. The runner could back-fill missing keys from the current manifest at every start match, but then a running tournament's stored values would no longer be what its matches use. The game already knows the default for each of its options.

## Decision

We will require game services, through the game protocol, to apply their own default for any option key missing from start match. The tournament runner never back-fills keys.

## Consequences

- A game can add an option without breaking tournaments created before it, running ones included.
- What the runner stores is still exactly what it sends, so a tournament's stored values always describe its matches, apart from defaults the game applies for keys it added since.
- Every game must handle missing keys. An SDK can do it for authors.
- Removing or narrowing an option is not covered: a game that does so may reject a running tournament's values at start match, which pauses the tournament ([Pause a tournament on a match error](./0060-pause-a-tournament-on-a-match-error.md)). The guide for game authors says to add options only with defaults, and never to narrow or remove one while tournaments may still use it.

## Alternatives considered

- **The runner back-fills missing keys from the current manifest:** the game wouldn't need to handle missing keys, but stored values would stop being what matches use, and a running tournament's values would change underneath it.
- **Storing the option-schema version a tournament was validated against, and checking it before each match:** would let the runner predict that a game will reject a tournament's values, but it couldn't do anything different with that knowledge than the pause a rejection already causes.
