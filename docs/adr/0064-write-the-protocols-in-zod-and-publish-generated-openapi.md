---
type: adr
status: accepted
date: 2026-12-12
summary: Each protocol's zod schemas and route definitions are written first, in its own package, and the OpenAPI document generated from them is committed as the published, language-neutral contract, with CI failing if it is stale, so zod stays the only schema language, both sides implement the same route values, and contract changes show as diffs.
tags: [architecture, game-protocol, player-protocol, tooling]
---

# Write the protocols in zod and publish the generated OpenAPI document

## Context

[Extend Arcturus only through published protocols](./0004-extend-arcturus-through-published-protocols.md) makes the game protocol and the player protocol the only ways to extend Arcturus. It says the contracts are defined first, in a language-neutral form, and code in every language follows them. It left the specification format and schema tooling to a later decision.

Authors in other languages need a contract they can read without TypeScript, and OpenAPI is the usual language-neutral form for HTTP APIs. Inside the repository, [Use zod as the only schema library](./0010-use-zod-as-the-only-schema-library.md) makes zod the one schema language at every boundary, and both sides of each protocol have TypeScript implementations here: the platform services, and the core games and agents.

The contract can start from either end. Hand-written OpenAPI is contract-first to the letter, but the TypeScript side then needs zod generated from it. Generators that turn OpenAPI into zod 4 produce rough output for the shapes the protocols need, such as discriminated unions, and the YAML would be the only hand-written schemas in the repository. Zod can instead be the source, with OpenAPI generated from it (see [Generate OpenAPI documents with `@hono/zod-openapi`](./0071-generate-openapi-documents-with-hono-zod-openapi.md)).

## Decision

We will write each protocol first as zod schemas and route definitions, in its own package (`packages/game-protocol`, and `packages/player-protocol` when the player protocol is designed), before anything implements it.

- The OpenAPI document is generated from the package and committed beside it.
- CI fails if the committed document doesn't match what the package generates.
- The committed OpenAPI document is the published contract. Authors in any language read it, and a guide in `docs/extend/` explains the rules a schema can't express.
- Platform services and core games and agents implement the package's route definitions, rather than restating them.

This is how the "language-neutral form" of [Extend Arcturus only through published protocols](./0004-extend-arcturus-through-published-protocols.md) is met. That ADR otherwise stands.

## Consequences

- Zod remains the only schema language in the repository, and no code generator sits between the contract and the TypeScript that implements it.
- Both sides of a protocol in this repository compile against the same values, so they can't drift apart in shape.
- Every contract change appears in a pull request as a diff of the committed OpenAPI document, which a reviewer can read as an outside author would.
- The language-neutral contract is generated, so anything the generator can't express in OpenAPI can't be part of the contract. Schemas have to stay within what converts cleanly.
- Authors in other languages work from a generated document rather than one written for them. The guide in `docs/extend/` has to make up for anything the document reads awkwardly.
- Publishing the packages and the documents is left to the packaging and release decisions.

## Alternatives considered

- **Hand-written OpenAPI first, with zod generated from it:** contract-first in the strictest sense, but it adds a code generator with rough zod 4 output, and the protocols would be the only schemas in the repository written as YAML.
