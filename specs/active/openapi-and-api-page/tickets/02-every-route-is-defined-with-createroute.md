---
type: ticket
status: ready
blocked-by: ["01"]
scopes: [arcturus]
---

# 02: Every route is defined with `createRoute`

Part of [the spec](../spec.md); delivers user stories 4, 5 and 9.

## What to build

Every route in the example service is a `createRoute` value on an `OpenAPIHono` app, built by the runtime's factory. That includes its area routers and the app that `service-runtime`'s app factory returns ([Build every service's app from one runtime factory](../../../../docs/adr/0049-build-every-services-app-from-one-runtime-factory.md)). Behaviour doesn't change: this makes the document in ticket 03 possible.

The vertical-slice pattern's route rule changes to the new shape, and its exemplar follows. The error-handling and service composition root patterns change wherever their wiring did. A contributor adding a slice then finds one way to write its route.

This ticket also settles the spec's open question on shared problem-details responses: whether routes declare their `400`, `404`, `409` and other problem-details responses from one schema in `service-runtime`.

## Acceptance criteria

- [ ] Every route in the example service, and every level of its app, is defined through the runtime's factory, and no plain Hono app is mounted anywhere in it.
- [ ] The example service's existing API tests pass unchanged, including every `400` with zod's issue codes.
- [ ] The service's `AppType` and typed client still type-check, with the same routes and problem-details responses as before.
- [ ] The vertical-slice pattern's route rule describes `createRoute` and `app.openapi`, and its exemplar points at the converted slices. The other patterns whose wiring changed are updated in the same change.
- [ ] The decision on shared problem-details responses is applied to every route and recorded in the vertical-slice pattern.
