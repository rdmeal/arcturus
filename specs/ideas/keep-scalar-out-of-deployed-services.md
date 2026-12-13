---
type: idea
summary: Keep @scalar/api-reference (about 250 packages, Vue among them, 58 MB, used only for one 4.8 MB prebuilt bundle) out of deployed services, likely by making it an optional dependency loaded only when the API page flag is on, to be weighed when the first deployment image is built.
scopes: [arcturus]
raised-in: openapi-and-api-page 03
---

# Deployed services don't install Scalar

## The problem

`@arcturus/service-runtime` depends on `@scalar/api-reference` at runtime to serve Scalar's API page ([Serve a Scalar API page only when a config flag is on](../../docs/adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md)). That package brings about 250 packages, Vue among them, and takes 58 MB in `node_modules`. All the page uses is one file, its 4.8 MB prebuilt `dist/browser/standalone.js`. Every service installs it, including deployed ones where the flag is off and the page never loads. The cost is image size and a bigger supply-chain surface in production, not runtime work. Nothing reads the bundle unless the page is requested.

It can't be measured yet: no service is packaged for deployment. Weigh it when the first image is built.

## What we know

- **Keep it as it is:** the simplest, and fully inside the age gate and pinning ([Guard the dependency supply chain](../../docs/adr/0020-guard-the-dependency-supply-chain.md)). The weight lands everywhere.
- **Make Scalar optional (the lean):** an optional peer or dev dependency of `service-runtime`, loaded with a dynamic import only when the flag is on, so a production install with `--prod` leaves it out. It keeps the age gate. An operator who turns the flag on in a deployed service would get a clear error at startup instead of a page, which narrows what ADR 0072 allows. The "flag on, package missing" path needs a test.
- **A separate `@arcturus/api-page` package,** which services depend on only in development: the same trade-off, with a cleaner boundary and one more package.
- **Commit the bundle to the repo:** 4.8 MB with no dependencies, but outside the age gate and the lockfile, updated by hand. That's close to the pinned CDN that ADR 0072 rejected.
- **A lighter package** that ships only the prebuilt bundle: not checked whether Scalar publishes one. `swagger-ui-dist` shows the shape, but ADR 0072 chose Scalar for its API client.
- The wiring is in `packages/service-runtime/src/app/api-page.ts` (`serveApiPage`). `@scalar/hono-api-reference`, which renders the page's HTML, is light, so the weight is all `@scalar/api-reference`.

## What needs settling

- Do operators need the API page in deployed services? If not, making Scalar optional is simple, and ADR 0072's consequence that an operator may turn it on should change with it.
- Does Scalar publish a bundle-only package?
- How services are packaged for deployment, and what image size and dependency count we hold them to.
