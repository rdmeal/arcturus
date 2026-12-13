---
type: ticket
status: in-progress
blocked-by: ["02"]
scopes: [arcturus]
---

# 03: Each service serves its OpenAPI document and a Scalar page

Part of [the spec](../spec.md); delivers user stories 2, 3, 6, 7 and 8.

## What to build

A contributor running the example service locally opens a page in a browser, sees every endpoint with its request and response schemas, and sends requests from it.

- **Document and page:** when a flag in the service's config is on, the service serves its OpenAPI document, generated from its routes, and a Scalar API page that loads it. Scalar's front-end assets are served by the service itself, from the installed package, never from a CDN ([Serve a Scalar API page only when a config flag is on](../../../../docs/adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md)).
- **Off by default:** with the flag off, neither the document nor the page exists. The flag is on in the example service's `.env.development`.
- **Every service the same way:** the wiring lives in `service-runtime`, so a service only passes its config.
- **A guard:** a test fails if a route is missing from the document, for example because it was mounted on a plain Hono app.

This ticket settles the spec's remaining open questions:

- the paths of the document and the page;
- whether `/health/*` appears in the document;
- whether the two new routes appear in the service's `AppType`;
- the flag's name, and whether it's a shared setting from `service-runtime`, as the log settings are.

## Acceptance criteria

- [ ] With the flag on, the document is served and lists every one of the example service's routes, with their request and response schemas.
- [ ] With the flag on, the page is served, and every asset it loads is served by the service itself.
- [ ] With the flag off, which is the default, requests for the document and the page answer `404`.
- [ ] A test fails when a route is missing from the document.
- [ ] The flag is read only in the config module, with no special case for the environment, and it is on in the example service's `.env.development`.
- [ ] The tech stack guide lists Scalar, linking the ADR.
- [ ] The decisions on the open questions are recorded where a contributor will find them: the composition root pattern, or the runtime's README.

## Notes

- The tests build the app with config from test values, so they set the flag directly and never read `.env.development`.
