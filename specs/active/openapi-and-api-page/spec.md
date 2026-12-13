---
type: spec
status: in-progress
scopes: [arcturus]
created: 2026-12-12
---

# OpenAPI documents and an API page for every service

## Problem

A contributor running a service locally has no way to see its endpoints or try one from a browser. They have to read the slices' schemas and write requests by hand.

The published protocols are about to be built as route values that both sides implement, and the services' routes have to be defined the same way. Today each slice's route is a plain Hono app with a validator. Nothing generates a document from it, and nothing checks that a handler returns what its route promises.

The library chosen for this, `@hono/zod-openapi`, has one property still to confirm: that a handler's response is type-checked against its route's declared responses. If it isn't, the choice is revisited. Finding that out after the protocols are built on it would mean rework.

## Solution

Every service defines its routes with `@hono/zod-openapi`, and can serve its OpenAPI document and a Scalar API page while it runs locally.

- **A spike comes first.** It confirms that response type-checking works before anything else is changed.
- **Every slice's route is a `createRoute` value** registered on an `OpenAPIHono` app, at every level of the service's app. `service-runtime`'s app factory builds these apps and sets the validation hook, so validation failures still become problem details with zod's issue codes.
- **When a config flag is on**, each service serves its generated OpenAPI document and a Scalar page that drives the API. Scalar's front-end bundle comes from the installed npm package. The flag is off by default and on in each service's `.env.development`.
- **The example service is converted**, and the vertical-slice pattern's route rule and its exemplar are updated in the same change, along with any other pattern whose route or validation wiring changes. The tech stack guide gains the new libraries.

## User stories

1. As a contributor, I want to know early whether `@hono/zod-openapi` type-checks a handler's response against its route, so that the protocols aren't built on a library that doesn't deliver it.
2. As a contributor, I want to open a page on a locally running service and send requests to its endpoints from it, so that I can try an endpoint without writing a client.
3. As a contributor, I want the OpenAPI document generated from the routes themselves, so that it can't drift from the code.
4. As a contributor, I want a handler that returns a status or body its route doesn't declare to fail type checking, so that mistakes show up before tests run.
5. As a contributor, I want an invalid request to keep producing a `400` with problem details carrying zod's issue codes after the switch, so that the web frontend's error translation keeps working.
6. As a contributor, I want a test to fail when a route is mounted in a way that drops it from the document, so that the document can't silently miss endpoints.
7. As an operator, I want a deployed service to serve neither the document nor the page unless I turn the flag on, so that it doesn't map its endpoints for anyone who can reach it.
8. As a contributor, I want the page's front-end code to come from an installed package rather than a CDN, so that it goes through the same supply-chain checks as every other dependency.
9. As a contributor adding a slice, I want the vertical-slice pattern and its exemplar to show the new route shape, so that I write it the same way as every other slice.

## Decisions

- [Generate OpenAPI documents with `@hono/zod-openapi`](../../../docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md): the whole feature. Its spike is the first piece of work, and the rest waits on it.
- [Serve a Scalar API page only when a config flag is on](../../../docs/adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md): the flag, the page, and the bundle from the npm package.
- [Build every service's app from one runtime factory](../../../docs/adr/0049-build-every-services-app-from-one-runtime-factory.md): the wiring lives in `service-runtime`, so every service gets it from its app factory.
- [Give validation issues zod's codes to translate](../../../docs/adr/0053-give-validation-issues-zods-codes-to-translate.md): the validation hook must keep producing the same `400` bodies.
- [Load configuration only in each service's config module](../../../docs/adr/0031-load-configuration-only-in-each-services-config-module.md): the flag is read in the config module, with no special case for `NODE_ENV`.
- [Guard the dependency supply chain](../../../docs/adr/0020-guard-the-dependency-supply-chain.md): the new packages go through the usual age gate, and Scalar's bundle isn't loaded from a CDN.
- [Keep the services' own APIs unversioned](../../../docs/adr/0037-keep-the-services-own-apis-unversioned.md): the documents describe private APIs, which is why they're off outside development.
- **The RPC client keeps working:** the web frontend's typed client reads route types from the app, so the switch must leave each service's `AppType` usable by it.

## Testing

The boundary is each service's own HTTP API, exercised by the in-process API tests on the example service. They prove:

- with the flag on, the OpenAPI document is served and lists every one of the service's routes, with their request and response schemas; with the flag off, neither the document nor the page exists;
- with the flag on, the page is served, and its front-end assets are served by the service itself;
- an invalid request still answers `400` with problem details carrying zod's issue codes, as the existing tests already check;
- the example service's existing behaviour is unchanged, as its existing API tests already check.

Response type-checking can't be shown through HTTP. The spike proves it with a type-level test: a handler returning an undeclared status or body has to fail `vp check`.

## Out of scope

- The protocol packages and their committed OpenAPI documents. They come with the walking skeleton.
- The tournament runner and the player gateway, which don't exist yet. They are built on this from the start.
- Any document or page meant for readers outside a running installation.

## Open questions

These were left open when the generator was chosen. They are small and easy to reverse, so they're settled when the work is planned:

- Does `/health/*` appear in the document?
- What are the paths of the document and the page, such as `/openapi.json` and `/docs`?
- Do those two routes appear in the service's RPC `AppType`?
- What is the config flag called, and is it a shared setting from `service-runtime`, as the log settings are?

The question whether routes declare shared problem-details responses is settled in [vertical-slice rule 8](../../../docs/patterns/vertical-slice.md): they spread `problemResponses` from `service-runtime`.
