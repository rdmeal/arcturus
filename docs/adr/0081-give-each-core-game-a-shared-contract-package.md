---
type: adr
status: accepted
date: 2026-12-12
summary: Each core game's game contract (its decisions, the shapes of state, history and actions, and its option keys) is a zod package under games/<game>/contract, which the game's service and its core agents both import, a narrow exception to importing only from packages/, so the two sides can't drift and the package can be published for authors later.
tags: [architecture, monorepo]
---

# Give each core game a contract package its service and agents share

## Context

The game protocol treats a decision request's state and history, and the action, as opaque JSON: each game defines and documents its own game contract. A core game's service and its core agents are separate packages (`games/<game>/service` and `games/<game>/agents`), and services and games import only from `packages/`, never from each other ([Organise the repository as pnpm package-based workspaces](./0016-organise-the-repository-as-pnpm-workspaces.md)). Core agents use only the published protocols, as an outside author's would ([Extend Arcturus only through published protocols](./0004-extend-arcturus-through-published-protocols.md)).

The protocols themselves are written as zod schemas in their own packages, which both sides import ([Write the protocols in zod and publish the generated OpenAPI document](./0064-write-the-protocols-in-zod-and-publish-generated-openapi.md)). Nothing yet says where a game's own shapes live.

## Decision

We will give each core game a contract package, `games/<game>/contract` (`@arcturus/<game>-contract`), holding zod schemas for its decision names, the shapes of its state, history and actions, and its game option keys. The game's service and its core agents both import it. That is the one exception to importing only from `packages/`, and only that game's own service and agents may import its contract package.

## Consequences

- A game's service and its agents can't drift apart on the game contract's shapes, the same guarantee the protocol packages give between the platform and games.
- The package holds only the game contract, never game logic, so core agents still know no more than an outside author who reads the game's docs.
- The game's player-author doc links the package. It can be published to npm for outside TypeScript authors, as the protocol packages will be.
- Authors in other languages get only the docs. A JSON Schema generated from the package could serve them later, as a second generated artefact.

## Alternatives considered

- **Agents write their own schemas from the game's docs**, as an outside author would: the letter of ADR 0004, but two copies of the same shapes in one repository, kept in step by hand.
- **The schemas in the game service, exported to the agents:** agents would depend on the game's service package and could import its logic.
