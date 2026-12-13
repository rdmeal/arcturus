---
type: plan
---

# Plan 01: One slice's response is type-checked against its route

Implements [ticket 01](../tickets/01-one-slices-response-is-type-checked-against-its-route.md), part of [the spec](../spec.md).

## Context

- **Test boundary:** the example service's own HTTP API, through its in-process API tests. Response type-checking can't be seen through HTTP, so a type-level test that `vp check` type-checks proves it.
- **ADRs:**
  - [0071: Generate OpenAPI documents with `@hono/zod-openapi`](../../../../docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md): routes are `createRoute` values registered with `app.openapi` on `OpenAPIHono` apps, built by a `service-runtime` factory that sets the validation hook. This spike confirms response type-checking before anything else moves.
  - [0049: Build every service's app from one runtime factory](../../../../docs/adr/0049-build-every-services-app-from-one-runtime-factory.md): shared wiring lives in `service-runtime`, and a factory takes no options until a service needs them.
  - [0053: Give validation issues zod's codes to translate](../../../../docs/adr/0053-give-validation-issues-zods-codes-to-translate.md): the `400` body stays `invalid-request` with `issues` of `{ path, code, message }`, where `code` is zod's own.
  - [0020: Guard the dependency supply chain](../../../../docs/adr/0020-guard-the-dependency-supply-chain.md): the new package goes through the `minimumReleaseAge` gate in `pnpm-workspace.yaml`.
- **Patterns:**
  - [vertical-slice](../../../../docs/patterns/vertical-slice.md): rules 4, 8, 9 and 10 (names, `route.ts`, routers, the inferred-return-type disable comment). `send-message` is its exemplar.
  - [error-handling](../../../../docs/patterns/error-handling.md): rules 7 and 8 (validation failures as problem details, `WithProblemDetails` on `AppType`).
  - [service-api-test](../../../../docs/patterns/service-api-test.md): the existing `send-message` tests, which must pass unchanged.
- **Planning decisions:**
  - The factory is `createApiApp()`, in `packages/service-runtime/src/app/api-app.ts`. Its `defaultHook` throws the existing `RequestValidationError`, reusing `toIssue`, so `errorHandler` stays the one place that writes the `400` body. `validateRequest` stays until ticket 02 converts the other slices.
  - Only `service-runtime` depends on `@hono/zod-openapi`. It re-exports `createRoute`, as it re-exports `sql`, so the example service adds no dependency. Lint bans importing `@hono/zod-openapi` outside `api-app.ts`, the way `@hono/zod-validator` is banned outside `validate-request.ts`, because an `OpenAPIHono` built directly has no hook.
  - `route.ts` exports the route value as `sendMessageRouteConfig` and keeps the factory as `sendMessageRoute(deps)`, so `router.ts` and vertical-slice rule 4 stay as they are. Ticket 02 settles the naming in the pattern.
  - The route declares only its `201` response. The client still gets the problem-details bodies from `WithProblemDetails`. Whether routes declare the shared problem responses (the spec's first open question) is settled when ticket 02 is planned.
  - The route sets `request.body.required: true`, so a request without a JSON content type can't skip validation. Check this against the library's docs with context7.
  - The type-level test stays after the spike, as a regression guard.
  - Pattern rewrites (vertical-slice rule 8, error-handling rule 7) belong to ticket 02, as the spec says. Until then `send-message` differs from vertical-slice rule 8.

## Steps

- [x] **1. Build OpenAPIHono apps from `createApiApp`, with problem-details validation**
  - **Goal:** `service-runtime` can build `OpenAPIHono` apps whose invalid requests answer today's `400` problem details. No service uses it yet, so the build stays green.
  - **Files:**
    - `packages/service-runtime/package.json`: add `@hono/zod-openapi` (1.6.x, needing zod `^4` and Hono `>=4.10`, both already met). The user runs `vp install`, which applies the age gate.
    - `packages/service-runtime/src/app/api-app.ts` (new): `createApiApp()` returns `new OpenAPIHono({ defaultHook })`, where the hook throws `RequestValidationError` built from the failed result's zod issues. Leave the return type inferred, with the vertical-slice rule 10 disable comment.
    - `packages/service-runtime/src/errors/validate-request.ts`: export `toIssue`, or a function turning a zod error into `RequestValidationError`, so both validators share it.
    - `packages/service-runtime/src/index.ts`: export `createApiApp` and re-export `createRoute`.
    - `vite.config.ts`: add a `zodOpenApiBan` for `@hono/zod-openapi` to `productionImportBans`, with a message pointing to `createApiApp` and `createRoute` from `@arcturus/service-runtime`, plus an override for `packages/service-runtime/src/app/api-app.ts` (and `index.ts` if it re-exports from the package directly), modelled on the `validate-request.ts` one.
  - **Read first:** [error-handling](../../../../docs/patterns/error-handling.md) rule 7; [0053](../../../../docs/adr/0053-give-validation-issues-zods-codes-to-translate.md); the `@hono/zod-openapi` docs on `defaultHook`, `createRoute` and `request.body.required`, through context7.
  - **Tests:** `packages/service-runtime/src/app/api-app.test.ts` (new, no database), against a small `createRoute` route with a JSON body, mounted on `createServiceApp()` so the real `errorHandler` answers:
    - `answers 400 problem details whose issues carry zod's codes for an invalid body`
    - `answers 400 problem details without issues for a body that isn't JSON`
    - `passes a valid body to the handler`
  - **Check:** `vp check packages/service-runtime vite.config.ts`, then the user runs `! vp test packages/service-runtime/src/app/api-app.test.ts`.

- [x] **2. Define `send-message` with `createRoute`, and prove its response is type-checked**
  - **Goal:** `send-message` is registered with `app.openapi` on a `createApiApp()` app. A type-level test shows that an undeclared status or a mismatched body fails type checking. The area router and the rest of the service are unchanged, and the build stays green.
  - **Files:**
    - `services/example/src/messaging/send-message/route.ts`:
      - Export `sendMessageRouteConfig = createRoute({ method: "post", path: "/send-message", request: { body: { content: { "application/json": { schema: sendMessageInput } }, required: true } }, responses: { 201: { content: { "application/json": { schema: sendMessageOutput } }, description } } })`.
      - `sendMessageRoute(deps)` returns `createApiApp().openapi(sendMessageRouteConfig, handler)`. The handler still parses the result with `sendMessageOutput` and returns it with `c.json(…, created)`.
    - `services/example/src/messaging/send-message/route.test-d.ts` (new; `vp test` doesn't collect it, but the example's `tsconfig` includes all of `src`, so `vp check` type-checks it):
      - a clean `createApiApp().openapi(sendMessageRouteConfig, …)` registration that returns a valid `201`, as a control;
      - `// @ts-expect-error` on a handler that returns a valid body with status `200`;
      - `// @ts-expect-error` on a handler that returns `{ id: 1 }` with `201`.
  - **Read first:** [vertical-slice](../../../../docs/patterns/vertical-slice.md) rules 8–10; [error-handling](../../../../docs/patterns/error-handling.md) rule 8.
  - **Tests:** the type-level test above. The existing tests in `send-message.test.ts` must pass unchanged, including the `expectTypeOf<InferResponseType<…, 400>>().toEqualTypeOf<ProblemDetails>()` assertion.
  - **If the check doesn't hold:** if either `@ts-expect-error` line is reported unused, which means the library doesn't reject that handler, try only the obvious fixes: returning with an explicit status, or `strict` options from the library's docs. If neither works, don't weaken the test. Write the finding in Notes (what compiled that shouldn't have, and the library version), leave steps 3 and 4 unticked, and stop, so that ADR 0071 is revisited before ticket 02.
  - **Check:** `vp check services/example`. Then, to confirm the expectations bite, remove each `@ts-expect-error` in turn and see `vp check` fail, then restore it. The user runs `! vp test services/example/src/messaging/send-message`.

- [x] **3. List `@hono/zod-openapi` in the tech stack guide**
  - **Goal:** the guide names the library and links its ADR.
  - **Files:** `docs/develop/tech-stack.md`: add a row (or extend the HTTP framework row) for API routes and OpenAPI generation with [`@hono/zod-openapi`](https://github.com/honojs/middleware/tree/main/packages/zod-openapi), linking [0071](../../../../docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md).
  - **Read first:** the `writing-docs` skill.
  - **Tests:** none.
  - **Check:** `vp fmt --check docs/develop/tech-stack.md`

**4. Acceptance criteria**, checked at the test boundary:

- [x] A type-level test fails `vp check` when the `send-message` route's handler returns an undeclared status, and when it returns a body that doesn't match the declared response: proven by the two `@ts-expect-error` registrations in `services/example/src/messaging/send-message/route.test-d.ts`, which `vp check` reports if they stop being errors.
- [x] `send-message`'s existing API tests pass unchanged, including an invalid request answering `400` with problem details whose issues carry zod's codes: proven by `answers 201 with the new message's ID` and `answers 400 problem details with invalid-request for an empty body` in `services/example/src/messaging/send-message/send-message.test.ts`.
- [x] The service's typed client still type-checks against `send-message`, including its problem-details responses: proven by `vp check services/example`, which covers the `$post` calls and the `InferResponseType<…, 400>` assertion in `send-message.test.ts`.
- [x] The tech stack guide lists `@hono/zod-openapi`, linking the ADR: proven by the row in `docs/develop/tech-stack.md` (step 3).

## Notes

- 2026-12-13: `@hono/zod-openapi` answers a body with a missing or non-JSON `Content-Type` with `HTTPException(415)` before zod runs. `errorHandler` answers that 415 as `400 invalid-request` without `issues`, and step 1 tests it with `a body without a JSON content type answers 400 problem details without issues`. Corrected after review R1.2: Hono's validator didn't throw for such a body. It skipped parsing and validated `{}`, so it used to answer `400` _with_ `issues`.
- 2026-12-13: Follow-up: error-handling rule 7 should say that a body without a JSON content type answers 400 without `issues` (ticket 02) → [ticket 02](../tickets/02-every-route-is-defined-with-createroute.md)
- 2026-12-13: `createRoute` is exported from `api-app.ts` (and from there by `index.ts`), so only `api-app.ts` is exempt from the new `@hono/zod-openapi` import ban in `vite.config.ts`.
- 2026-12-13: An `OpenAPIHono` with no `defaultHook` inherits its parent's when mounted under one. Ticket 02 may lean on this when every level becomes an `OpenAPIHono`.
- 2026-12-13: Spike result: the check holds with `@hono/zod-openapi` 1.6.4. Removing either `@ts-expect-error` fails `vp check` with TS2322, because the handler's return must be `TypedResponse<{ id: string }, 201, "json">`. A probe (not committed) showed that a bare `new Response(…)` and `c.text(…, 201)` are rejected the same way, so there's no untyped escape hatch. ADR 0071's condition is met.
- 2026-12-13: After review R1.1: `service-runtime`'s `createRoute` wraps the library's, and its type requires `required: true` on any `request.body`, because without it a request with no body skips validation and the handler gets `{}`.
- 2026-12-13: Follow-up: vertical-slice rule 8 should say that a request body is `required: true`, and that `createRoute` enforces it, with why (ticket 02) → [ticket 02](../tickets/02-every-route-is-defined-with-createroute.md)
