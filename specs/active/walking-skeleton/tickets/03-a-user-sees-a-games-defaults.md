---
type: ticket
status: ready
blocked-by: ["02"]
scopes: [tournament-runner]
---

# 03: A user sees a game's defaults with their sources

Part of [the spec](../spec.md); delivers user story 5.

## What to build

Before setting up a tournament, a user can see the value each game option and match setting will take, and where it comes from.

The defaults query resolves every game option from the game's manifest, and every match setting (the decision deadline, the error budget, the maximum match duration) through the chain of defaults: the game's suggestion, then the operator config, then the built-in value (30 seconds, 3, and 3600 seconds). Each value carries its source. The same resolution is what later tickets use to store a tournament's settings complete.

## Acceptance criteria

- [ ] The defaults query returns every game option from the manifest with its default and the source `game`.
- [ ] A match setting the manifest suggests has the source `game`; one only the operator config sets has the source `operator`; otherwise the built-in value has the source `built-in`.
- [ ] An unknown or unavailable game is a `404` problem.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Store tournament settings complete, with per-stage overrides](../../../../docs/adr/0063-store-tournament-settings-complete-with-per-stage-overrides.md).
- The `stage` and `tournament` levels of the chain apply only once a tournament exists; the merge they need is built with ticket 04.
