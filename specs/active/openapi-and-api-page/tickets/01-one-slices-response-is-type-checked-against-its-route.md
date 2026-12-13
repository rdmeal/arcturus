---
type: ticket
status: in-progress
blocked-by: []
scopes: [arcturus]
---

# 01: One slice's response is type-checked against its route

Part of [the spec](../spec.md); delivers user stories 1, 4 and 5.

## What to build

This is the spike. It confirms that `@hono/zod-openapi` delivers what [Generate OpenAPI documents with `@hono/zod-openapi`](../../../../docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md) chose it for, before anything else moves to it.

- **The runtime's factory:** `service-runtime` gains a way to build `OpenAPIHono` apps whose validation hook turns an invalid request into the same `400` problem details as today, each issue carrying zod's own code.
- **One slice:** the example service's `send-message` command, which has a request body and answers `201` with the new ID, defines its route with `createRoute`, and is registered with `app.openapi`. Its area router and the rest of the service stay as they are for now.
- **The check:** a type-level test shows that a handler returning a status or body its route doesn't declare fails `vp check`.

If the check doesn't hold, the ticket ends with that finding written down, and the ADR is revisited before ticket 02 starts.

## Acceptance criteria

- [ ] A type-level test fails `vp check` when the `send-message` route's handler returns an undeclared status, and when it returns a body that doesn't match the declared response.
- [ ] `send-message`'s existing API tests pass unchanged, including an invalid request answering `400` with problem details whose issues carry zod's codes.
- [ ] The service's typed client still type-checks against `send-message`, including its problem-details responses.
- [ ] The tech stack guide lists `@hono/zod-openapi`, linking the ADR.

## Notes

- `@hono/zod-openapi` 1.6.4 needs zod `^4.0.0` and Hono `>=4.10.0` (checked on npm, 2026-12-12). New dependencies go through the age gate in [Guard the dependency supply chain](../../../../docs/adr/0020-guard-the-dependency-supply-chain.md).
- The validation hook is per app, so the factory is what keeps every slice's validation failures the same ([Give validation issues zod's codes to translate](../../../../docs/adr/0053-give-validation-issues-zods-codes-to-translate.md)).
