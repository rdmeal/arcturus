---
type: plan
---

# Plan 02: Every route is defined with `createRoute`

Implements [ticket 02](../tickets/02-every-route-is-defined-with-createroute.md), part of [the spec](../spec.md).

## Context

- **Test boundary:** the example service's own HTTP API, through its in-process API tests, which must pass unchanged. `AppType` and the typed client are proven by `vp check services/example`, which type-checks the `$get`/`$post` calls and the `InferResponseType` assertions in the tests.
- **ADRs:**
  - [0071: Generate OpenAPI documents with `@hono/zod-openapi`](../../../../docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md): every route is a `createRoute` value registered with `app.openapi`, and every level of a service's app is an `OpenAPIHono` built by the runtime's factory. A plain Hono sub-app silently drops its routes from the document.
  - [0049: Build every service's app from one runtime factory](../../../../docs/adr/0049-build-every-services-app-from-one-runtime-factory.md): `createServiceApp()` keeps installing request logging, health and the error handler, now on an `OpenAPIHono`. Factories take no options a service doesn't need.
  - [0053: Give validation issues zod's codes to translate](../../../../docs/adr/0053-give-validation-issues-zods-codes-to-translate.md): a `400` stays `invalid-request` with `issues` of `{ path, code, message }`.
- **Patterns:**
  - [vertical-slice](../../../../docs/patterns/vertical-slice.md): rules 4, 8, 9 and 10, rewritten in step 5. `send-message` is already converted (plan 01).
  - [error-handling](../../../../docs/patterns/error-handling.md): rules 7 and 8, and "When not to".
  - [service-composition-root](../../../../docs/patterns/service-composition-root.md): rule 12.
  - [service-api-test](../../../../docs/patterns/service-api-test.md): the existing slice tests, unchanged.
- **Planning decisions:**
  - **Shared problem-details responses (the spec's first open question):** yes. `service-runtime` defines a `problemDetails` zod schema, and `ProblemDetails` becomes `z.infer<typeof problemDetails>`, so the shape has one home. `problemResponses(...statuses)` returns `responses` entries for the given problem statuses, each with `application/problem+json` content of that schema and a standard description. A route declares `400` if it validates a request, plus the statuses its handler can throw (`404`, `409`, `422`), and never `500`. These declarations are for the document; `WithProblemDetails` stays the client's source of error types, so `AppType` and the `InferResponseType<…, 400 | 404>` assertions don't change.
  - **Naming:** the `createRoute` value is `<slice>RouteConfig`, and the factory stays `<slice>Route(deps)`, as plan 01 left them. Rule 4 gains the one name.
  - **Health:** `health.ts` becomes two `createRoute` values (`200`, and `503` for readiness) on `createApiApp()`. Whether they're hidden from the document is ticket 03's question.
  - **Every level from `createApiApp()`:** `createServiceApp()`, the area routers and the slices all start from `createApiApp()`, never `new OpenAPIHono()` (which lint already bans outside `api-app.ts`).
  - **`validateRequest` is removed** once nothing uses it, with the `@hono/zod-validator` dependency and its lint ban. The user runs `vp install`.
  - **Lint bans plain Hono apps:** `no-restricted-imports` forbids importing `Hono` from `hono` in production code, so no service can mount a plain app. Ticket 03's "the document lists every route" test covers the rest of user story 6.
  - **Spec bookkeeping:** step 5 removes the settled open question from the spec, pointing at the vertical-slice rule.

## Steps

- [x] **1. Declare problem-details responses from `service-runtime`**
  - **Goal:** `service-runtime` exports `problemDetails` and `problemResponses`. No route uses them yet, and `ProblemDetails` keeps the same type, so the build stays green.
  - **Files:**
    - `packages/service-runtime/src/errors/problem-details.ts`: `problemDetails` zod schema (`type: z.literal("about:blank")`, `title`, `status`, `detail`, `code`, optional `issues` of `{ path, code, message }`), with `ProblemDetails` and `ProblemIssue` inferred from it. `problemResponses<S extends ProblemStatus>(...statuses: S[])`, returning `{ [status]: { content: { "application/problem+json": { schema: problemDetails } }, description } }` for each status, with a standard description per status (e.g. "The request is not valid." for 400). Export `ProblemStatus` only if a route type needs it.
    - `packages/service-runtime/src/index.ts`: export `problemDetails` and `problemResponses`.
  - **Read first:** [error-handling](../../../../docs/patterns/error-handling.md) rules 4, 5 and 8; the `@hono/zod-openapi` docs on `responses` with non-JSON content types and on `getOpenAPI31Document`, through context7.
  - **Tests:** in `packages/service-runtime/src/app/api-app.test.ts`, against a small route declaring `...problemResponses(400, 404)`, read through the app's `getOpenAPI31Document(…)`:
    - `a route's declared problem responses appear in its document as problem details`
    - In `problem-details.test.ts` (or a `.test-d.ts` next to it): `expectTypeOf<z.infer<typeof problemDetails>>()` equals the previous `ProblemDetails` shape, so the client type didn't move.
  - **Check:** `vp check packages/service-runtime`, then the user runs `! vp test packages/service-runtime/src/app/api-app.test.ts packages/service-runtime/src/errors/problem-details.test.ts`.

- [x] **2. Build `createServiceApp` and the health endpoints on `createApiApp`**
  - **Goal:** the app every service starts from is an `OpenAPIHono`, and `/health/live` and `/health/ready` are `createRoute` values. Behaviour is unchanged, so the build stays green.
  - **Files:**
    - `packages/service-runtime/src/app/health.ts`: `liveRouteConfig` and `readyRouteConfig` via `createRoute` (method `get`, paths `/live` and `/ready`, responses `200` with a `{ status }` zod schema and, for ready, `503`), registered with `createApiApp().openapi(…)`. Keep `isReachable`, `isWorkerRunning` and the `as const` statuses, so the RPC types stay literal.
    - `packages/service-runtime/src/app/service-app.ts`: start from `createApiApp()` instead of `new Hono()`, keeping the order: `.use(requestLogging())`, `.route("/health", health(options))`, `.onError(errorHandler)`.
  - **Read first:** [0049](../../../../docs/adr/0049-build-every-services-app-from-one-runtime-factory.md); [vertical-slice](../../../../docs/patterns/vertical-slice.md) rule 10.
  - **Tests:** the existing `service-app.test.ts` (request logging with the matched route, health logged at debug, every readiness case), `services/example/src/health.test.ts`, `health-ready.test.ts` and `request-log.test.ts`, unchanged.
  - **Check:** `vp check packages/service-runtime services/example`, then the user runs `! vp test packages/service-runtime/src/app services/example/src/health.test.ts services/example/src/health-ready.test.ts services/example/src/request-log.test.ts`.

- [x] **3. Convert the example service's slices and area routers**
  - **Goal:** every slice is a `createRoute` value on `createApiApp()`, each declares its `problemResponses`, and both area routers start from `createApiApp()`. The API tests pass unchanged and `AppType` still type-checks.
  - **Files:**
    - `services/example/src/messaging/get-message/route.ts`: `getMessageRouteConfig` (`get`, `/get-message`, `request.query: getMessageInput`, `200` with `getMessageOutput`, `...problemResponses(400, 404)`); `getMessageRoute(deps)` registers it with `.openapi`.
    - `services/example/src/inbox/receive-message/route.ts`: `receiveMessageRouteConfig` (`post`, `/receive-message`, JSON body `receiveMessageInput` with `required: true`, `204` with no content, `...problemResponses(400)`); handler returns `c.body(null, noContent)`.
    - `services/example/src/inbox/list-received-messages/route.ts`: `listReceivedMessagesRouteConfig` (`get`, `/list-received-messages`, no request, `200` with `listReceivedMessagesOutput`).
    - `services/example/src/messaging/send-message/route.ts`: add `...problemResponses(400)` to its responses.
    - `services/example/src/messaging/router.ts`, `services/example/src/inbox/router.ts`: start from `createApiApp()`, drop the `hono` import.
    - `services/example/src/messaging/send-message/route.test-d.ts`: still passes; adjust only if the added problem responses change what the `@ts-expect-error` lines reject (they must still be errors).
  - **Read first:** [vertical-slice](../../../../docs/patterns/vertical-slice.md) rules 8–10; [error-handling](../../../../docs/patterns/error-handling.md) rule 8; `send-message/route.ts` as the model; the `@hono/zod-openapi` docs on `request.query` and on a response with no content, through context7.
  - **Tests:** every existing test under `services/example/src/messaging` and `services/example/src/inbox`, unchanged, including the `400` cases with zod's issue codes and the `InferResponseType<…, 400>`/`<…, 404>` assertions.
  - **If a typed-client assertion breaks:** if declaring a problem status on a route changes `InferResponseType` for that status (e.g. it no longer equals `ProblemDetails`), don't loosen the assertion. Try declaring the problem responses so they merge cleanly with `WithProblemDetails`; if that fails, write the finding in Notes and stop, because decision 1 needs revisiting.
  - **Check:** `vp check services/example`, then the user runs `! vp test services/example`.

- [x] **4. Remove `validateRequest`, and ban plain Hono apps**
  - **Goal:** nothing validates through `@hono/zod-validator`, and lint stops production code from building a plain Hono app. The build stays green.
  - **Files:**
    - `packages/service-runtime/src/errors/validate-request.ts`: delete `validateRequest` and the `zValidator` import; keep `RequestValidationError` and `requestValidationError`. Rename the file only if its name now misleads (e.g. to `request-validation-error.ts`), updating imports.
    - `packages/service-runtime/src/index.ts`: drop the `validateRequest` export.
    - `packages/service-runtime/src/app/api-app.ts`: its doc comment no longer mentions `validateRequest`.
    - `packages/service-runtime/package.json`: remove `@hono/zod-validator`. The user runs `vp install`.
    - `packages/service-runtime/src/errors/problem-details.test.ts`: `validatingApp` becomes a `createRoute` with a JSON body registered on `createServiceApp()`, keeping its test cases and names.
    - `vite.config.ts`: remove `zodValidatorBan` and the `validate-request.ts` override. Add a `honoAppBan` (`no-restricted-imports` path `hono`, `importNames: ["Hono"]`, message pointing to `createApiApp` from `@arcturus/service-runtime` and vertical-slice rule 8) to `productionImportBans`. Check whether any `service-runtime` file still imports `Hono`; if none does, no override is needed.
  - **Read first:** [docs/develop/linting.md](../../../../docs/develop/linting.md); the existing `zodOpenApiBan` in `vite.config.ts` as the model.
  - **Tests:** the existing `problem-details.test.ts` cases, now through a route. Confirm the ban bites by adding `import { Hono } from "hono"` to a slice, seeing `vp check` fail, and removing it.
  - **Check:** `vp check packages/service-runtime services/example vite.config.ts`, then the user runs `! vp install` and `! vp test packages/service-runtime`.

- [x] **5. Document the new route shape**
  - **Goal:** the patterns and guides describe `createRoute`, `app.openapi`, `createApiApp` and `problemResponses`, and nothing describes `validateRequest`.
  - **Files:**
    - `docs/patterns/vertical-slice.md`:
      - rule 4: the route value is `<slice>RouteConfig`;
      - rule 8: `route.ts` exports `<slice>RouteConfig`, made with `createRoute` from `service-runtime` (request `query` or `body`, the body `required: true`, which `createRoute` enforces because otherwise a request without a body skips validation), declaring its success response and its `problemResponses` (`400` if it validates a request, plus each status its handler can throw, never `500`); and `<slice>Route(deps)`, which registers it with `createApiApp().openapi(…)` and an inline handler, whose return is type-checked against the declared responses;
      - rule 9: area routers and `createApp` chain onto `createApiApp()` / `createServiceApp()`, never a plain Hono app, which lint forbids and which would drop its routes from the document;
      - rule 10: unchanged unless wording names Hono apps specifically;
      - exemplar: all four slices, `messagingRouter` and `inboxRouter`.
    - `docs/patterns/error-handling.md`: "When not to" and rule 7 describe validation by the route's `createRoute` schemas through `createApiApp`'s hook, not `validateRequest`; a body that isn't valid JSON, or has no JSON content type, answers 400 without `issues` (plan 01's notes). Rule 8: the declared `problemResponses` are for the document; `WithProblemDetails` stays the client's type.
    - `docs/patterns/service-composition-root.md` rule 12: `createServiceApp()` returns the `OpenAPIHono` app every service chains onto.
    - `packages/service-runtime/README.md`: replace the `validateRequest` section with `createApiApp`, `createRoute` and `problemResponses`.
    - `docs/develop/linting.md`: the `no-restricted-imports` row lists the `Hono` ban instead of the `@hono/zod-validator` one, linking vertical-slice rule 8.
    - `docs/develop/tech-stack.md`: check whether anything names `@hono/zod-validator` or `validateRequest` and update it.
    - `specs/active/openapi-and-api-page/spec.md`: remove the shared problem-details open question, noting it's settled in vertical-slice rule 8.
  - **Read first:** the `writing-docs` skill; the `pattern` skill (for changing a pattern).
  - **Tests:** none.
  - **Check:** `vp fmt --check docs packages/service-runtime/README.md specs/active/openapi-and-api-page`, and `grep -rn "validateRequest\|zod-validator" docs packages services vite.config.ts` finds nothing outside `specs/archive`.

**6. Acceptance criteria**, checked at the test boundary:

- [x] Every route in the example service, and every level of its app, is defined through the runtime's factory, and no plain Hono app is mounted anywhere in it: proven by the `Hono` import ban in `vite.config.ts` passing `vp check` (step 4), with every route file, both routers, `health.ts` and `service-app.ts` built on `createApiApp()` (steps 2 and 3).
- [x] The example service's existing API tests pass unchanged, including every `400` with zod's issue codes: proven by `vp test services/example`, including `answers 400 problem details with invalid-request for an empty body` in `services/example/src/messaging/send-message/send-message.test.ts` and the `400` cases in `get-message.test.ts` and `receive-message.test.ts`.
- [x] The service's `AppType` and typed client still type-check, with the same routes and problem-details responses as before: proven by `vp check services/example`, covering the `$get`/`$post` calls in the tests and the `InferResponseType<…, 400>` and `<…, 404>` assertions in `send-message.test.ts` and `get-message.test.ts`.
- [x] The vertical-slice pattern's route rule describes `createRoute` and `app.openapi`, and its exemplar points at the converted slices. The other patterns whose wiring changed are updated in the same change: proven by step 5's edits to `vertical-slice.md`, `error-handling.md` and `service-composition-root.md`.
- [x] The decision on shared problem-details responses is applied to every route and recorded in the vertical-slice pattern: proven by `problemResponses` in every slice's `route.ts` (step 3), `a route's declared problem responses appear in its document as problem details` in `packages/service-runtime/src/app/api-app.test.ts`, and vertical-slice rule 8 (step 5).

## Notes

- 2026-12-13: Step 3 stopped on its stop condition. A route's declared problem response reaches the client through Hono's `JSONParsed`, which turns `issues?: ProblemIssue[]` into `issues?: ProblemIssue[] | undefined`. `WithProblemDetails` keeps the exact type, so `InferResponseType<…, 400 | 404>` becomes a union of the two and the `toEqualTypeOf<ProblemDetails>()` assertions fail. Making `issues` `z.optional` (not `z.exactOptional`) merges them and the example's assertions pass, but `ProblemDetails` gains `| undefined` on `issues`, which step 1's `problem-details.test-d.ts` rejects. Awaiting the developer's ruling. The slice conversions are left uncommitted.
- 2026-12-13: Ruling (option A): `problemDetails.issues` is `z.optional`, so `ProblemDetails` has `issues?: ProblemIssue[] | undefined`, matching what a declared problem response infers, and the client's `400`/`404` types are `ProblemDetails` again. `problem-details.test-d.ts` (step 1's guard) now expects that shape. Deviation for the PR: the client type of `issues` gains `| undefined`.
- 2026-12-13: Step 4 renamed `validate-request.ts` to `request-validation-error.ts`. The `Hono` ban sets `allowTypeImports: true`, because `packages/service-testing/src/create-service-test.ts` and `packages/service-runtime/test/serve-app.ts` import the `Hono` type. The lockfile still lists `@hono/zod-validator` until the developer runs `vp install`.
- 2026-12-13: Step 5 also added a `linting.md` row for the `@hono/zod-openapi` ban, which plan 01 had left out.
- 2026-12-13: After review R1.1: `createServiceApp` calls `app.use(requestLogging())` as its own statement, because Hono's `use` returns a plain Hono type and lost `openapi` and `getOpenAPI31Document` for every `createApp`. `service-app.test-d.ts` guards it, and vertical-slice rule 9 names `use` as the one call that isn't chained. Ticket 03 can call `getOpenAPI31Document` on the service's app.
