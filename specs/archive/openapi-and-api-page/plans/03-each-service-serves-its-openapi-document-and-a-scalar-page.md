---
type: plan
---

# Plan 03: Each service serves its OpenAPI document and a Scalar page

Implements [ticket 03](../tickets/03-each-service-serves-its-openapi-document-and-a-scalar-page.md), part of [the spec](../spec.md).

## Context

- **Test boundary:** each service's own HTTP API, exercised by the in-process API tests on the example service. The mechanism (flag off, page assets) is also proven by `service-runtime`'s own app tests on `createServiceApp`.
- **ADRs:**
  - [0072: Serve a Scalar API page only when a config flag is on](../../../../docs/adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md): off by default, on in `.env.development`, Scalar's bundle served from the npm package, never jsDelivr, wiring in `service-runtime`.
  - [0071: Generate OpenAPI documents with `@hono/zod-openapi`](../../../../docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md): a plain Hono sub-app drops its routes from the document, hence the guard.
  - [0049: Build every service's app from one runtime factory](../../../../docs/adr/0049-build-every-services-app-from-one-runtime-factory.md): this is the first option the factory gains because a service needs it.
  - [0031: Load configuration only in each service's config module](../../../../docs/adr/0031-load-configuration-only-in-each-services-config-module.md): the flag is read only in `config.ts`, with no `NODE_ENV` check.
  - [0020: Guard the dependency supply chain](../../../../docs/adr/0020-guard-the-dependency-supply-chain.md): the `@scalar/*` packages go through the one-week `minimumReleaseAge`.
  - [0037: Keep the services' own APIs unversioned](../../../../docs/adr/0037-keep-the-services-own-apis-unversioned.md): the document's `info.version` is `"unversioned"`.
- **Patterns:**
  - [service-composition-root](../../../../docs/patterns/service-composition-root.md): config, the shared settings and `createServiceApp`; it records this ticket's decisions.
  - [service-api-test](../../../../docs/patterns/service-api-test.md): the example service's new API test.
  - [service-test-data](../../../../docs/patterns/service-test-data.md): only if the example test needs a request body.
- **Planning decisions:**
  - **Paths:** the document at `/openapi.json` (OpenAPI 3.1, via `doc31`), the page at `/docs`, and Scalar's bundle at `/docs/scalar.js`.
  - **`/health/*` is in the document:** they're real routes, and including them means the guard needs no exception.
  - **The three routes stay out of `AppType`:** they're registered unchained (as `app.use` already is), so the web frontend's RPC client never sees routes that may not exist.
  - **The flag:** `API_PAGE_ENABLED`, a shared `apiPageSettings` from `service-runtime/src/settings.ts`, spread into each service's schema as `logSettings` is: `z.stringbool().default(false)`. A service's `Config` carries it as `apiPage: Readonly<{ enabled: boolean }>`.
  - **The factory option:** `createServiceApp({ db?, worker?, apiPage?: { enabled: boolean; title: string } })`. With it missing or `enabled: false`, none of the three routes is registered, so they answer `404`. The document's `info` is `{ title, version: "unversioned" }`.
  - **Why it works when registered first:** checked in `@hono/zod-openapi` 1.6.4: `doc31` builds the document from the app's registry on each request, and `.route()` copies a sub-app's definitions into the parent's registry when it's mounted. So `createServiceApp` registers the document route before the service chains its own routers, and they still appear.
  - **Scalar:** `@scalar/hono-api-reference`'s `Scalar({ url: "/openapi.json", cdn: "/docs/scalar.js", withDefaultFonts: false, pageTitle: title })` renders the page. A `cdn` URL makes it load the single-file UMD bundle; `withDefaultFonts: false` stops it fetching fonts from Scalar's server. `/docs/scalar.js` serves `@scalar/api-reference`'s `dist/browser/standalone.js`, resolved from the installed package. Both packages are dependencies of `service-runtime`.
  - **The flag in tests:** the example service's `testConfig` turns the flag on for all its tests. The off case and the default are proven in `service-runtime`.
  - **The guard:** `undocumentedRoutes(app)` in `@arcturus/service-testing` lists the app's routes that aren't in its document. It compares `app.routes`, skipping middleware (method `ALL`) and the document, page and bundle routes and turning `:id` into `{id}`, with the document's paths and methods. The example service asserts it's `[]`.
  - **Where the decisions are written down:** the paths, `/health` in the document and the routes kept out of `AppType` in the composition-root pattern; the option and `apiPageSettings` in the runtime README.
  - **`.env.development` is edited by the developer:** the implementing session can't read or write it, so step 4 hands over the line `API_PAGE_ENABLED=true` for `services/example/.env.development`.

## Steps

- [x] **1. Add the shared `apiPageSettings` to `service-runtime`**
  - **Goal:** a service can spread the flag into its settings schema; nothing reads it yet, so the build stays green.
  - **Files:**
    - `packages/service-runtime/src/settings.ts`: add `apiPageSettings = { API_PAGE_ENABLED: z.stringbool().default(false) }`, with a doc comment like `logSettings`'s.
    - `packages/service-runtime/src/index.ts`: export it.
    - `packages/service-runtime/README.md`: extend the `parseSettings(schema, source), logSettings and ConfigError` entry to cover `apiPageSettings`.
  - **Read first:** [service-composition-root](../../../../docs/patterns/service-composition-root.md) (Configuration).
  - **Tests:** in `packages/service-runtime/src/settings.test.ts`:
    - `the API page is off when API_PAGE_ENABLED is missing`
    - `setting API_PAGE_ENABLED to true turns the API page on`
    - `an API_PAGE_ENABLED that isn't a boolean is a ConfigError naming it`
  - **Check:** `vp check packages/service-runtime`, and the developer runs `! vp test packages/service-runtime/src/settings.test.ts`.
- [x] **2. Serve the document and the Scalar page from `createServiceApp` when the flag is on**
  - **Goal:** with `apiPage.enabled`, every service's app serves `/openapi.json`, `/docs` and `/docs/scalar.js`; without it, none exists. No service passes the option yet, so behaviour is unchanged.
  - **Files:**
    - `packages/service-runtime/package.json`: add `@scalar/hono-api-reference` and `@scalar/api-reference`. The developer runs `vp install`, which applies the age gate. Check with context7 that the middleware's options are still `url`, `cdn`, `withDefaultFonts` and `pageTitle`, and find the bundle's path in the installed package. If its `exports` don't allow resolving `dist/browser/standalone.js`, resolve the package folder and join the path.
    - `packages/service-runtime/src/app/api-page.ts` (new): `serveApiPage(app: OpenAPIHono, { title }: { title: string }): void`. It registers `app.doc31("/openapi.json", { openapi: "3.1.0", info: { title, version: "unversioned" } })`, `app.get("/docs", Scalar({ … }))` and `app.get("/docs/scalar.js", …)`. The bundle route answers the bundle with a JavaScript content type, read once and kept. Not exported from the package.
    - `packages/service-runtime/src/app/service-app.ts`: add the option `apiPage?: { enabled: boolean; title: string }`. When it's enabled, call `serveApiPage(app, apiPage)` unchained, after `use(requestLogging())` and before mounting `/health`, so the routes stay out of the returned type. Update the doc comment.
    - `packages/service-runtime/src/app/service-app.test-d.ts`: assert the returned type has no `/openapi.json` or `/docs` route.
    - `packages/service-runtime/README.md`: document the `apiPage` option under `createServiceApp`, with the three paths.
  - **Read first:** ADR [0072](../../../../docs/adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md); `packages/service-runtime/src/app/api-app.ts`.
  - **Tests:** in `packages/service-runtime/src/app/service-app.test.ts`, a new `describe("the API page")`, building `createServiceApp({ apiPage: { enabled: true, title: "Things" } })` and chaining an `openapi` route after it:
    - `with the API page off, the document and the page answer 404` (no option, and `enabled: false`)
    - `the document lists routes added after the app was created, and the health endpoints`
    - `the page loads the document from the service`
    - `every script the page loads is served by the service`: each `<script src>` and `<link href>` in the page is a relative path, and fetching it from the app answers 200
    - `the page loads nothing from another origin`: no `http://` or `https://` URL in the page's HTML
  - **Check:** `vp check packages/service-runtime`, and the developer runs `! vp test packages/service-runtime/src/app/service-app.test.ts`.
- [x] **3. Add the `undocumentedRoutes` guard to `@arcturus/service-testing`**
  - **Goal:** a test can find the routes an app serves but its document leaves out.
  - **Files:**
    - `packages/service-testing/src/undocumented-routes.ts` (new): `undocumentedRoutes(app: OpenAPIHono): string[]`, returning `"<METHOD> <path>"` for each route in `app.routes` with no matching operation in `app.getOpenAPI31Document(…)`. It skips middleware (method `ALL`) and `/openapi.json`, `/docs` and `/docs/scalar.js`, and turns `:param` into `{param}` before comparing. If `@hono/zod-openapi` isn't a dependency of `service-testing` yet, type the parameter from `createServiceApp`'s return type in `@arcturus/service-runtime`.
    - `packages/service-testing/src/index.ts`: export it.
    - `packages/service-testing/README.md`: document it.
  - **Read first:** none.
  - **Tests:** in `packages/service-testing/src/undocumented-routes.test.ts`:
    - `an app whose routes are all registered with openapi has no undocumented routes`
    - `a plain Hono sub-app's routes are undocumented`
    - `a path parameter matches its documented form`
  - **Check:** `vp check packages/service-testing`, and the developer runs `! vp test packages/service-testing/src/undocumented-routes.test.ts`.
- [x] **4. Turn the flag on in the example service**
  - **Goal:** the example service serves its document and page when `API_PAGE_ENABLED` is on, as it is locally, and a test guards that every route is documented.
  - **Files:**
    - `services/example/src/config.ts`: spread `...apiPageSettings` into the schema; add `readonly apiPage: Readonly<{ enabled: boolean }>` to `Config`, built in `parseConfig`.
    - `services/example/src/app.ts`: `createServiceApp({ db: deps.db, worker: deps.worker, apiPage: { ...deps.config.apiPage, title: "Example service" } })`.
    - `services/example/src/test/test.ts`: add `API_PAGE_ENABLED: "true"` to `testConfig`.
    - `services/example/.env.development`: **the developer adds** `API_PAGE_ENABLED=true`. Hand them the line and wait for confirmation before committing.
  - **Read first:** [service-api-test](../../../../docs/patterns/service-api-test.md); [service-composition-root](../../../../docs/patterns/service-composition-root.md) (Configuration).
  - **Tests:** in `services/example/src/api-page.test.ts` (new), using the example service's `test` fixture:
    - `the document lists every route the service serves`: `undocumentedRoutes(app)` is `[]`, and the document's paths include `/messaging/…`, `/inbox/…` and `/health/…`
    - `the document carries a route's request and response schemas`: for one POST route, the operation has a `requestBody` JSON schema, and its success response has a JSON schema
    - `the page is served and loads the service's document`
  - **Check:** `vp check services/example`, and the developer runs `! vp test services/example`, since the existing API tests must still pass with the flag on.
- [x] **5. Write down the decisions**
  - **Goal:** a contributor finds the paths, the flag and the guard where they look.
  - **Files:**
    - `docs/develop/tech-stack.md`: add an "API page" row: [Scalar](https://scalar.com/), served from the npm package behind a config flag, linking ADR [0072](../../../../docs/adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md).
    - `docs/patterns/service-composition-root.md`: in Configuration, a service spreads `apiPageSettings` as it does `logSettings`. In Lifecycle and health, with the flag on, `createServiceApp` serves `/openapi.json`, `/docs` and `/docs/scalar.js`; the document includes `/health/*`; the three routes are left out of `AppType`; and each service has a test asserting `undocumentedRoutes(app)` is `[]`.
    - `specs/active/openapi-and-api-page/spec.md`: replace the open questions with a line saying they're settled in the composition-root pattern.
  - **Read first:** the `writing-docs` skill.
  - **Tests:** none.
  - **Check:** `vp fmt --check docs/develop/tech-stack.md docs/patterns/service-composition-root.md specs/active/openapi-and-api-page/spec.md`

**6. Acceptance criteria**, checked at the test boundary:

- [x] With the flag on, the document is served and lists every one of the example service's routes, with their request and response schemas: proven by `the document lists every route the service serves` and `the document carries a route's request and response schemas` in `services/example/src/api-page.test.ts`
- [x] With the flag on, the page is served, and every asset it loads is served by the service itself: proven by `the page is served and loads the service's document` in `services/example/src/api-page.test.ts`, and `every script the page loads is served by the service` and `the page loads nothing from another origin` in `packages/service-runtime/src/app/api-page.test.ts`
- [x] With the flag off, which is the default, requests for the document and the page answer `404`: proven by `with the API page off, the document and the page answer 404` in `packages/service-runtime/src/app/api-page.test.ts`, and `the API page is off when API_PAGE_ENABLED is missing` in `packages/service-runtime/src/settings.test.ts`
- [x] A test fails when a route is missing from the document: proven by `a plain Hono sub-app's routes are undocumented` in `packages/service-testing/src/undocumented-routes.test.ts`, guarding the example service through `the document lists every route the service serves`
- [x] The flag is read only in the config module, with no special case for the environment, and it is on in the example service's `.env.development`: `services/example/src/config.ts` reads it through `apiPageSettings`, and the developer confirms the line is in `.env.development`
- [x] The tech stack guide lists Scalar, linking the ADR: `docs/develop/tech-stack.md`
- [x] The decisions on the open questions are recorded where a contributor will find them: `docs/patterns/service-composition-root.md` and `packages/service-runtime/README.md`

## Notes

- 2026-12-13: Step 2's tests are in `packages/service-runtime/src/app/api-page.test.ts`, not `service-app.test.ts`, which would pass the lint limit of 10 imports. The acceptance criteria point at the new file.
- 2026-12-13: Scalar 1.87 deprecates `withDefaultFonts` (it loads no web fonts any more), so it isn't passed. It defaults `telemetry` to true and shows developer tools on localhost, both calling Scalar's servers, so the page passes `telemetry: false` and `showDeveloperTools: "never"`. The bundle can still reach Scalar's servers from features the developer uses, such as sharing a document; the tests prove only that the page loads nothing from another origin.
- 2026-12-13: `@scalar/api-reference` brings about 250 packages, including Vue, as runtime dependencies of `service-runtime`, only to serve its prebuilt `dist/browser/standalone.js` (4.8 MB). Its `exports` don't include that file, so `api-page.ts` resolves it next to the package's main entry.
- 2026-12-13: Deviation: `pnpm-workspace.yaml` denies `vue-demi`'s build script in `allowBuilds`, because `strictDepBuilds` failed the install on it. Its postinstall only switches Vue 2 and 3 shims, which the prebuilt bundle doesn't need.
- 2026-12-13: `undocumentedRoutes` takes `Pick<ReturnType<typeof createServiceApp>, "routes" | "getOpenAPI31Document">` and reads the document from the app, so the API page needn't be on. It also strips a path parameter's inline regex and `?` marker. The lint ban on plain `Hono` apps doesn't apply to test files, so its test needs no disable comment.
- 2026-12-13: Deviation, agreed with the developer: `createServiceTest` gains an `app` fixture (the app `client` wraps), because the typed client can't reach routes outside `AppType` and `undocumentedRoutes` needs the app. The service-testing README and service-api-test rules 4 and 7 document it.
- 2026-12-13: Deviation: `undocumentedRoutes` takes any Hono app (`Pick<Hono, "routes">`) and throws a `TypeError` when the app can't produce a document, because the `app` fixture is typed as the service's `AppType`, a plain Hono type.
- 2026-12-13: The implementing session can't read `.env.development`, so the developer confirmed that its only change, committed in step 4, is `API_PAGE_ENABLED=true`.
- 2026-12-13: After review R1.3: the page also passes `agent: { disabled: true }`, because Scalar's agent is on by default on localhost and uploads the whole document to Scalar's servers.
- 2026-12-13: Follow-up: weigh the cost of `@scalar/api-reference` (about 250 packages, Vue among them, in every service's runtime dependencies, even where the flag is off, to serve one prebuilt file) against loading Scalar only when the flag is on, vendoring the file or a lighter package (idea) → [idea](../../../ideas/keep-scalar-out-of-deployed-services.md)
