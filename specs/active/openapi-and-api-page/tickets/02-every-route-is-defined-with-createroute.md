---
type: ticket
status: in-progress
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

## Notes

From [plan 01's Notes](../plans/01-one-slices-response-is-type-checked-against-its-route.md#notes):

- Vertical-slice rule 8 says that a request body is `required: true`. `service-runtime`'s `createRoute` won't type-check without it, because without the flag a request with no body skips validation and the handler gets `{}` typed as the schema.
- Error-handling rule 7 says that a body without a JSON content type answers `400 invalid-request` without `issues`. `@hono/zod-openapi` rejects it with a 415 before zod runs, and `errorHandler` answers that 415 as a 400.
