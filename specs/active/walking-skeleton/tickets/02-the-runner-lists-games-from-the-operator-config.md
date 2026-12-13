---
type: ticket
status: in-progress
blocked-by: ["01"]
scopes: [tournament-runner]
---

# 02: The tournament runner lists games from the operator config

Part of [the spec](../spec.md); delivers user stories 1, 2 and 3.

## What to build

The tournament runner exists, reads the operator config, and tells a user which games they can run tournaments of.

- **The operator config** is a JSONC file named by an environment variable, which the runner's development env file points at a committed development config. It lists each game's ID, private URL and public base URL; the house agents, each with an ID, a name, its URL, its game and the name of the environment variable holding its player secret; the default match settings; and the result poll interval. At startup, a parse error names its position, and a value that fails validation names its field.
- **Listing games** fetches each game's manifest when asked, with a short in-memory cache, and stores each good fetch. A game is unavailable when the last fetch failed, its manifest was invalid, or it declared a protocol major the runner doesn't support; the reason is logged.

## Acceptance criteria

- [ ] A list-games query returns each game in the operator config with its ID, its name and description from the manifest, and whether it is available.
- [ ] A game whose manifest can't be fetched, is invalid, or declares an unsupported major is listed as unavailable, and the reason is logged.
- [ ] A good manifest is stored, so a later failed fetch still leaves the last good copy for later tickets to use.
- [ ] The runner fails to start with a message naming the position of a JSONC syntax error, or the field of an invalid value.
- [ ] A house agent whose player secret variable is missing from the environment stops the runner from starting.
- [ ] The runner starts straight after a clone with the committed development config.

## Notes

- This ticket starts only once tickets 01 and 02 of [the OpenAPI spec](../../openapi-and-api-page/spec.md) are done, because its spike could change how routes are defined.
- [Write the operator config in JSONC](../../../../docs/adr/0079-write-the-operator-config-in-jsonc.md), [Identify each game by an ID from the operator config](../../../../docs/adr/0069-identify-each-game-by-an-id-from-the-operator-config.md) and [Load configuration only in each service's config module](../../../../docs/adr/0031-load-configuration-only-in-each-services-config-module.md).
- Game services are faked with MSW from the game protocol package (the service endpoint mock pattern). The runner is a new service: add it to the codebase guide.
