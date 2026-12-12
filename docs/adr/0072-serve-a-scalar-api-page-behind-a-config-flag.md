---
type: adr
status: accepted
date: 2026-12-12
summary: Each service serves its OpenAPI document and a Scalar API page, with Scalar's bundle taken from the installed npm package, only when a config flag is on, as it is in .env.development, so developers can drive any API locally while deployed services expose neither and the page stays inside the dependency checks.
tags: [backend, tooling, local-development, security]
---

# Serve a Scalar API page only when a config flag is on

## Context

While developing, it helps to open a page on a running service, see every endpoint with its schemas, and send requests from it. Every service can generate an OpenAPI document ([Generate OpenAPI documents with `@hono/zod-openapi`](./0071-generate-openapi-documents-with-hono-zod-openapi.md)).

Nobody outside needs a service's own document. The tournament runner's API is private to the web frontend ([Keep the services' own APIs unversioned](./0037-keep-the-services-own-apis-unversioned.md)), and the player gateway and game services sit on a private network ([Co-host game services and register players at runtime](./0005-co-host-game-services-and-register-players-at-runtime.md)). Outside authors read the published protocol documents instead. A document served by a deployed service would only map its endpoints for an attacker.

Two pages are common in Hono, both checked in December 2026. Scalar has a built-in API client for sending requests. Swagger UI is the more familiar page, with a weaker client. Both load their front-end bundle from jsDelivr by default, which would bypass the checks every dependency goes through ([Guard the dependency supply chain](./0020-guard-the-dependency-supply-chain.md)).

Configuration is read only in each service's config module, and there are no special cases by environment ([Load configuration only in each service's config module](./0031-load-configuration-only-in-each-services-config-module.md)).

## Decision

We will serve each service's OpenAPI document and a Scalar API page only when a boolean in the service's config is on. It is off by default and on in `.env.development`. Scalar's bundle is served from the installed npm package, not from jsDelivr. The wiring lives in `@arcturus/service-runtime`, so every service gets it the same way.

## Consequences

- A developer can drive any service's API from a browser while running it locally.
- A deployed service exposes neither the document nor the page unless its operator turns the flag on.
- Scalar's bundle goes through the same age gate and pinning as every other dependency.
- The page is a development convenience, so nothing may depend on it being there.

## Alternatives considered

- **Always on:** no outside audience needs it, and it adds attack surface.
- **On when `NODE_ENV` is development:** an environment special case, which configuration rules out.
- **Swagger UI:** familiar, but its API client is weaker for driving an API.
- **Scalar's bundle from jsDelivr, pinned to a version:** less to serve, but it bypasses the dependency checks.
