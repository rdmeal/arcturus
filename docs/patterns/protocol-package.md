---
type: pattern
summary: Use when writing or changing a published protocol (the game protocol, the player protocol) — keep its zod schemas and createRoute values in one package with no app, generate its OpenAPI document from them, and commit the document with tests that fail when it is stale.
tags: [backend]
---

# Protocol packages

A protocol package holds one published protocol: the zod schemas and route values that both sides implement, and the OpenAPI document generated from them for authors in other languages. It keeps the TypeScript on both sides and the published document from drifting apart.

## When to use it

Whenever a protocol between Arcturus and code from other repositories is written or changed, such as the game protocol or the player protocol: a new endpoint, a new field, or a new schema either side parses.

## When not to

- For a service's own API. Its routes stay in its slices, and it serves its document from its API page.
- For one game's game contract. That goes in the game's contract package, which has no routes and no committed OpenAPI document.

## Rules

1. Each protocol has one package, `packages/<protocol>` (`@arcturus/<protocol>`), holding the schemas and route values of both sides. It holds no handlers and no app, and never depends on `@arcturus/service-runtime`, so it can be published without pulling in the services' runtime.
2. It imports `createRoute` and `OpenAPIHono` from `@hono/zod-openapi`, which lint allows only in protocol packages. A route with a request body sets `required: true` on it, as the runtime's own `createRoute` requires of services.
3. Each route is named `<endpoint>RouteConfig`, such as `getManifestRouteConfig` for `get-manifest`, the name a service's slice gives its own route value, so the slice that implements it can still name its route factory `<endpoint>Route`. The package exports every route by name and in one list, `<protocol>Routes`. Its paths follow the services' task-based style.
4. A schema both sides parse is exported with its inferred type. A rule that OpenAPI can't express, such as a default lying within its bounds, stays in the schema as a refinement, and the protocol's author guide states it, because the document leaves it out. A regex is published by giving the schema `.meta({ pattern })` built from the same source string as the regex, because the converter copies a regex's flags into the pattern, which then matches nothing.
5. `src/document.ts` exports `<protocol>Document()`, which registers every route in the list on a bare `OpenAPIHono`'s registry and returns an OpenAPI 3.1 document. Its `info.version` is the protocol's major version.
6. The document is committed as `openapi.json` at the package root and written only by the package's `generate` script. Nobody edits it by hand, and after changing a schema or route you run the script and commit the result with the change.
7. The package's tests check that the committed document is what `<protocol>Document()` generates, compared as parsed JSON so that formatting doesn't matter, and that the document lists every route in the list. `vp test` runs them, so the quality gate fails on a stale document.
8. Changes within a major version are additive only: a new field is optional or has a default, and no field is renamed, narrowed or removed. Anything else needs a new major.

## Exemplar

`packages/game-protocol`: `getManifestRouteConfig` in `src/get-manifest.ts` (a route), `gameProtocolRoutes` in `src/routes.ts` (the list), `gameProtocolDocument` in `src/document.ts` with `src/generate.ts` (the document and its script), and `src/document.test.ts` (the staleness and route-list tests).

## Related

- [Write the protocols in zod and publish the generated OpenAPI document](../adr/0064-write-the-protocols-in-zod-and-publish-generated-openapi.md)
- [Generate OpenAPI documents with `@hono/zod-openapi`](../adr/0071-generate-openapi-documents-with-hono-zod-openapi.md)
- [Version the game protocol by major version from its first publication](../adr/0065-version-the-game-protocol-by-major-version.md), whose additive-only rule rule 8 carries out.
- [Give protocol endpoints the services' task-based paths](../adr/0066-give-protocol-endpoints-task-based-paths.md)
- [Test protocol contracts with shared schemas and end-to-end tests](../adr/0073-test-protocol-contracts-with-shared-schemas-and-e2e-tests.md): fakes and factories use this package's schemas and route values.
- [Code principles](../develop/code-principles.md): rules 3 (be consistent) and 8 (parse at the boundary).
- [Vertical slices](./vertical-slice.md): how a service implements a protocol's route.
