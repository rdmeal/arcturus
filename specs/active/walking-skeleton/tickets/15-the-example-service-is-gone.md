---
type: ticket
status: ready
blocked-by: ["13"]
scopes: [arcturus]
---

# 15: The example service is gone and every pattern's exemplar is a real slice

Part of [the spec](../spec.md); delivers user story 18.

## What to build

A contributor copying a pattern finds a real slice of a real service, not the temporary example service.

The example service is deleted, with its database, its local infrastructure and its CI references. Each pattern whose exemplar is in it moves its exemplar to a slice in the tournament runner, the player gateway or the game service that follows the pattern; a pattern with no such slice yet goes back to "None yet".

## Acceptance criteria

- [ ] No file, script, Compose service, database or CI step refers to the example service.
- [ ] Every pattern's exemplar names a file that exists and follows the pattern, or reads "None yet".
- [ ] `vp check`, the tests and the system tests pass.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
