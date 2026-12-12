---
type: adr
status: accepted
date: 2026-12-12
summary: Protocol endpoints use the services' task-based style, POST commands and GET queries with IDs in the body or query string and never in the path, so a core game's protocol endpoints are ordinary slices and every call is easy to make in any language.
tags: [architecture, game-protocol, player-protocol]
---

# Give protocol endpoints the services' task-based paths

## Context

[Structure services as vertical slices](./0021-structure-services-as-vertical-slices.md) gives every service a task-based API: commands are `POST`s with a JSON body, queries are `GET`s with a query string, and IDs never appear in paths. It applies to each service's own API, and leaves the paths of the published protocols to be decided with the protocols, starting from that convention.

Core games are services in this repository, built from slices like any other. Their protocol endpoints are slices too. Protocol endpoints are also implemented by authors in any language, who are more used to REST paths such as `/matches/{matchId}/actions`.

## Decision

We will give protocol endpoints the same task-based paths as the services' own APIs, on both sides of each protocol: commands are `POST`s with a JSON body, queries are `GET`s with a query string, and IDs are always in the body or query string, never in the path. Each endpoint is named as a slice is, such as `start-match` or `get-match-result`.

## Consequences

- A core game's protocol endpoints are ordinary slices, with no exceptions to the slice rules.
- Every call is easy to make and to serve in any language: a JSON body or a query string, with no path parameters to route.
- Outside authors expecting REST meet a task-based API, as contributors already do in the services. The guide in `docs/extend/` explains the style.
- Protocol paths are part of the published contract, so a path can only change in a new major version (see [Version the game protocol by major version](./0065-version-the-game-protocol-by-major-version.md)).

## Alternatives considered

- **REST paths with IDs** (`/matches/{matchId}/actions`): more familiar to outside authors, but core games would need exceptions to the slice rules, and [Structure services as vertical slices](./0021-structure-services-as-vertical-slices.md) already explains why entity paths were rejected.
