---
type: adr
status: accepted
date: 2026-12-12
summary: The protocols and the services' own APIs define every route with @hono/zod-openapi's createRoute and OpenAPIHono, so a route is a value a protocol package can share and its declared responses constrain the handler, subject to a spike confirming that response type-checking works.
tags: [backend, tech-stack, game-protocol, player-protocol]
---

# Generate OpenAPI documents with `@hono/zod-openapi`

## Context

The protocols are written in zod and published as generated OpenAPI documents ([Write the protocols in zod and publish the generated OpenAPI document](./0064-write-the-protocols-in-zod-and-publish-generated-openapi.md)). Each service's own API also needs an OpenAPI document, to drive it from an API page while developing ([Serve a Scalar API page only when a config flag is on](./0072-serve-a-scalar-api-page-behind-a-config-flag.md)). Every service is built with Hono ([Build every service with Hono, wired by hand](./0009-build-every-service-with-hono.md)), and today each slice's route is a plain Hono app with a zod validator.

Two libraries generate OpenAPI from zod in Hono, both checked in December 2026:

- **`@hono/zod-openapi`** (1.6, maintained in `honojs/middleware`, needs zod 4): a route is a value made with `createRoute`, and registered on an `OpenAPIHono` app with `app.openapi(route, handler)`. A route's declared responses type the handler's return. It only finds routes on `OpenAPIHono` sub-apps, and its validation hook is set per app.
- **`hono-openapi`** (1.6, one small maintainer): middleware added to a plain Hono route, with responses described in a separate `describeRoute` call that nothing checks against the handler.

A protocol package has to give both sides something to implement, and the same library should serve the protocols and the services' own APIs.

## Decision

We will use `@hono/zod-openapi` to define every route and generate every OpenAPI document, for the protocols and for the services' own APIs.

- A protocol package exports its routes as `createRoute` values, which both sides implement.
- Every slice registers its route with `app.openapi(route, handler)` on an `OpenAPIHono` app, and every level of a service's app is an `OpenAPIHono`.
- `@arcturus/service-runtime` provides a factory for these apps that sets the validation hook, so validation failures still become problem details with zod's issue codes ([Give validation issues zod's codes to translate](./0053-give-validation-issues-zods-codes-to-translate.md)).

The first step of the implementation is a spike confirming that a handler's response is type-checked against the route's declared responses. If it isn't, this decision is revisited before anything is built on it.

## Consequences

- A route is a value, so a protocol's contract is one definition that both sides compile against.
- A handler can't return a status or body its route doesn't declare, so a document can't drift from the code on responses.
- The vertical-slice pattern's route rule changes from a plain Hono app with a validator to `createRoute` and `app.openapi`, and the runtime factory ([Build every service's app from one runtime factory](./0049-build-every-services-app-from-one-runtime-factory.md)) builds `OpenAPIHono` apps.
- A plain Hono sub-app mounted anywhere silently drops its routes from the document. A test that the document lists every route guards against it.
- Its types are heavier than plain Hono's, which may slow type checking as services grow.
- Schemas go through `@asteasolutions/zod-to-openapi`, so they have to stay within what it converts.

## Alternatives considered

- **`hono-openapi`:** fits the current slices with the smallest change and converts schemas through Standard Schema. Rejected because its responses are a second declaration that nothing checks against the handler, a route isn't a value a protocol package can share, and it depends on one maintainer.
- **Hand-written OpenAPI documents:** drift from the code with nothing to catch it, and rejected for the protocols by [Write the protocols in zod and publish the generated OpenAPI document](./0064-write-the-protocols-in-zod-and-publish-generated-openapi.md).
