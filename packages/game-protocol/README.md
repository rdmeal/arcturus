# @arcturus/game-protocol

The game protocol, the published contract between a game service and the platform, as zod schemas and route values that both sides implement. Its OpenAPI document, generated from them, is committed as `openapi.json` for authors in any language. How a protocol package is built is in the [protocol package](../../docs/patterns/protocol-package.md) pattern.

## Exports

- **`gameManifest`**, and its type **`GameManifest`:** a game service's description of itself, as [Shape the game manifest for protocol major 1](../../docs/adr/0082-shape-the-game-manifest-for-protocol-major-1.md) defines it.
- **`gameOptionDefinition`**, and **`GameOptionDefinition`:** one game option in a manifest, as [Define game options as an ordered list of typed definitions with required defaults](../../docs/adr/0083-define-game-options-as-ordered-typed-definitions.md) defines it.
- **`localizedText`** and **`suggestedMatchSettings`**, with their types: parts of the manifest.
- **`protocolMajor`:** reads only a manifest's `protocolVersion`, as any positive integer, so a manifest for another major can be told apart from an invalid one.
- **`getManifestRouteConfig`:** `GET /get-manifest`, which answers the game's manifest. A game service registers it with `app.openapi`.
- **`gameProtocolRoutes`:** every route above, in one list.
- **`gameProtocolDocument()`:** the protocol's OpenAPI 3.1 document, generated from `gameProtocolRoutes`.

## Regenerating the document

After changing a schema or route, run `vp run --filter @arcturus/game-protocol generate` from the repository root and commit `openapi.json` with the change.

## Testing

From the repository root, `vp test packages/game-protocol`. One test fails when the committed `openapi.json` differs from what the package generates.
