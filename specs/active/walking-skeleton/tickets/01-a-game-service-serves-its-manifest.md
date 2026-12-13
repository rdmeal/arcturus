---
type: ticket
status: in-progress
blocked-by: []
scopes: [arcturus, rock-paper-scissors]
---

# 01: A game service serves its manifest through the game protocol package

Part of [the spec](../spec.md); delivers user story 15, in part.

## What to build

The game protocol becomes a package that both sides implement, and the rock-paper-scissors game service is its first implementation: an author can read the protocol's OpenAPI document, and a caller can fetch the game's manifest.

- **The game protocol package** holds the manifest's schema (its protocol version, the game's own version, name and description by language, allowed player counts, what results contain, game option definitions, optional suggested match settings and replay page) and the get-manifest route. Its OpenAPI document is generated from them and committed, and CI fails when the committed document is stale. Later tickets add the protocol's other routes to the same package.
- **Rock-paper-scissors' contract package** holds its game option keys, so far only `rounds`.
- **The rock-paper-scissors game service** answers get-manifest: protocol major `1`, two players, ties possible, scores carried, one `rounds` option (1 to 99, default 3), and no replay page or suggested match settings.

## Acceptance criteria

- [ ] The game service answers get-manifest with a manifest that parses with the game protocol package's schema.
- [ ] The manifest says two players, `canTie` and `hasScores` true, and defines `rounds` as an integer option from 1 to 99 with a default of 3.
- [ ] The game protocol's OpenAPI document is committed, and CI fails when it differs from what the package generates.
- [ ] An option definition of each type (`enum`, `multiEnum`, `integer`, `boolean`) parses, and one without a default is rejected.
- [ ] The codebase guide lists the game protocol package, rock-paper-scissors' contract package and its game service.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Write the protocols in zod and publish the generated OpenAPI document](../../../../docs/adr/0064-write-the-protocols-in-zod-and-publish-generated-openapi.md), [Version the game protocol by major version from its first publication](../../../../docs/adr/0065-version-the-game-protocol-by-major-version.md), [Let a service with one capability leave out areas](../../../../docs/adr/0067-let-a-service-with-one-capability-leave-out-areas.md) and [Give each core game a contract package its service and agents share](../../../../docs/adr/0081-give-each-core-game-a-shared-contract-package.md).
- The CI check runs inside the quality gate, like every other check.
