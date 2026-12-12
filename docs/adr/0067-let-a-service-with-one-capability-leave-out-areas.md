---
type: adr
status: accepted
date: 2026-12-12
summary: A service puts every slice in an area or none, and a flat service serves its slices at /<slice>, so small services such as game services don't carry a path segment that tells nobody anything, while where a slice goes stays mechanical.
tags: [architecture, backend]
---

# Let a service with one capability leave out areas

## Context

[Structure services as vertical slices](./0021-structure-services-as-vertical-slices.md) puts every slice in `src/<area>/<slice>/` and every path at `/<area>/<slice>`, with areas named after capabilities. Areas group slices in a service that does several things, such as the tournament runner, so that where a new slice goes follows mechanically from its capability.

Some services do only one thing. A game service has about five protocol endpoints, all part of playing matches for the platform. Grouping them under an area such as `match-play` adds a path segment that tells nobody anything, and for protocol endpoints that segment would be fixed in the published contract (see [Give protocol endpoints the services' task-based paths](./0066-give-protocol-endpoints-task-based-paths.md)).

Making areas optional slice by slice would turn every new slice into a judgement call, which is the debate areas were meant to end. Moving a slice into an area later also changes its path: cheap for a service's own unversioned API, but a breaking change for a protocol endpoint.

## Decision

We will let a service choose, once, whether it uses areas: every slice in an area, or none.

- A service with areas follows [Structure services as vertical slices](./0021-structure-services-as-vertical-slices.md) as written.
- A flat service keeps its slices in `src/<slice>/`, served at `/<slice>`.
- A service uses areas when it covers more than one capability.

This replaces only "every path is `/<area>/<slice>`" in [Structure services as vertical slices](./0021-structure-services-as-vertical-slices.md). The rest of that ADR stands.

## Consequences

- Game services are flat, so their protocol endpoints have short paths such as `/start-match`.
- Within a service, where a slice goes is still mechanical.
- A flat service that grows a second capability has to move every slice into an area, which changes every path. For a service implementing a protocol, that means a new major version, so the choice is worth getting right at the start.
- Slice folders in a flat service sit beside `app.ts`, `config.ts` and `main.ts` at the root of `src/`.
- The vertical-slice pattern's rules on folders and paths change to allow flat services.

## Alternatives considered

- **Areas mandatory in every service:** game services would get paths such as `/match-play/start-match`, where the area adds nothing.
- **Areas optional for each slice:** every slice becomes a judgement call, and slices drift into areas later, changing their paths.
