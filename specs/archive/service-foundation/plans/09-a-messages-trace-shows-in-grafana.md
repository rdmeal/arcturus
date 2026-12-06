---
type: plan
---

# Plan 09: A message's whole trace shows in local Grafana

Implements [ticket 09](../tickets/09-a-messages-trace-shows-in-grafana.md), part of [the spec](../spec.md).

## Context

- **Test boundary:** the shared runtime's own tests, in-process with an in-memory span exporter, for propagation, links, retries, span names and annotated fields; and one manual check in Grafana with `vp run dev`, recorded in the pull request, for what no in-process test can exercise (the ESM hook, `pg` and `pino` patched under type stripping, loading through `--import`). See the spec's Testing section.
- **ADRs:**
  - [0038: Use OpenTelemetry for backend traces and logs](../../../../docs/adr/0038-use-opentelemetry-for-backend-telemetry.md): service code depends only on `@opentelemetry/api`; metrics are off unless `OTEL_METRICS_EXPORTER` is set.
  - [0039: Log with pino, to stdout and OTLP](../../../../docs/adr/0039-log-with-pino-to-stdout-and-otlp.md): the pino instrumentation adds trace IDs and sends records over OTLP; logs stay on stdout.
  - [0040: Run grafana/otel-lgtm as the local observability backend](../../../../docs/adr/0040-run-otel-lgtm-as-the-local-observability-backend.md): digest-pinned, Grafana on 3300, OTLP on 4317 and 4318, nothing depends on it, `infra:up` waits only for Postgres.
  - [0041: Start OpenTelemetry from service-runtime with Node's --import](../../../../docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md): exactly the http, undici, pg and pino instrumentations; `service.name` and `service.version` from the service's `package.json`, everything else from `OTEL_*` only; server spans named from Hono's matched route with `http.route`; the SDK flushed and shut down as shutdown's last step, inside the hard timeout.
  - [0042: Share one observability context between logs and spans](../../../../docs/adr/0042-share-one-observability-context-between-logs-and-spans.md): `annotate` sets `arcturus.`-prefixed snake_case attributes on the active span, and must still work without the SDK; no Baggage.
  - [0043: Trace each decision through jobs as its own trace](../../../../docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md): a reserved `_trace` payload key, a `CONSUMER` span `process <task name>` with job ID and attempt, retries as sibling spans, `newTrace` starting a new trace linked to its cause.
  - [0020: Guard the dependency supply chain](../../../../docs/adr/0020-guard-the-dependency-supply-chain.md): every new OTel package passes the release-age and trust checks, and the otel-lgtm image is pinned by digest.
- **Patterns:**
  - [observability](../../../../docs/patterns/observability.md): rules 7–9 (context fields, set by `service-runtime` for jobs), 14–16 (spans, `withSpan`).
  - [background job](../../../../docs/patterns/background-job.md): rules 11–13 (tracing).
  - [service composition root](../../../../docs/patterns/service-composition-root.md): rules 17 and 21 (shutdown order, the telemetry `--import`).
  - [child-process test](../../../../docs/patterns/child-process-test.md): the shutdown-order test in step 7.
- **Planning decisions:**
  - **The SDK is `@opentelemetry/sdk-node`'s `NodeSDK`, version 0.210 or later,** because it reads the `OTEL_*` variables itself, and from 0.210 an empty `metricReaders` list stops the Metrics SDK from starting whatever `OTEL_METRICS_EXPORTER` says.
  - **The new dependencies of `service-runtime`** are `@opentelemetry/sdk-node`, `@opentelemetry/instrumentation` (for the ESM hook), `@opentelemetry/instrumentation-http`, `-undici`, `-pg`, `-pino`, `@opentelemetry/resources` and `@opentelemetry/semantic-conventions`, with `@opentelemetry/sdk-trace-base` (for `InMemorySpanExporter`) and `@opentelemetry/sdk-trace-node` as dev dependencies if the test helper needs them beyond what `sdk-node` provides. Each passes ADR 0020's checks in the step that adds it.
  - **The ESM hook:** `telemetry.ts` calls `module.register("@opentelemetry/instrumentation/hook.mjs", import.meta.url)` before it starts the SDK, the hook OTel documents as supported, and imports nothing that loads `pino` or `pg`.
  - **Metrics off:** `metricReaders(env)` returns `[]` when `OTEL_METRICS_EXPORTER` isn't set, so metrics are off, and `undefined` when it is, so the SDK reads it and builds its own readers. Nothing writes to `process.env`.
  - **A `newTrace` job gets a short `PRODUCER` span,** named `create <task name>`: the root of a new trace, with a link to the span current when it was queued, ended at once, its context written to `_trace`. So a `newTrace` job's retries are siblings in the new trace, not a trace each. A job that continues its trace gets no producer span: its `process <task name>` spans are children of the span that queued it.
  - **pino needs nothing special:** `log` is created when `log.ts` first loads, after `--import` has patched `pino`, and the instance is never replaced. The pino instrumentation adds its own mixin beside ours and its OTLP stream beside our `sink`. The manual check confirms it.
  - **Server spans are renamed in `requestLogging`,** from the `route` it already works out: `trace.getActiveSpan()?.updateName(`${method} ${route}`)` and `http.route`, through the API only, not `@opentelemetry/core`'s RPC metadata.
  - **The flush:** a new `telemetry-shutdown.ts` holds one registered function. `telemetry.ts` registers `sdk.shutdown()` with it, and `startServer`'s `close()` awaits `shutdownTelemetry()` after `onClose`, so the flush finishes before the `process.exit()` that follows a shutdown that released jobs. Without the SDK it does nothing.
  - **The runtime tests are in-process:** a test helper registers a tracer provider with an in-memory exporter and the http and undici instrumentations, which need no ESM hook (http patches `Server.prototype.emit` and the request functions; undici reports through `diagnostics_channel`). The instrumentation list lives in one `instrumentations()`, used by both `telemetry.ts` and, for http and undici, the helper.
  - **The reserved key is enforced twice:** `defineTask`'s type rejects a payload schema whose output has `_trace`, and it throws at runtime for an object schema whose shape has it. `run` strips `_trace` before parsing, so strict schemas still pass and handlers never see it.
  - **`infra:up` becomes `docker compose up -d && docker compose up -d --wait postgres`,** so it starts everything and waits only for Postgres, whether or not the otel-lgtm image has a healthcheck.
  - **`withSpan(name, fn)` is added, though the ticket doesn't list it,** because the observability pattern's rule 15 names it and no ticket or idea scheduled it. It copies the current context fields onto the span it starts, as `arcturus.` attributes, through the same helper `annotate` uses.
  - **`annotate` sets fields on the active span only.** Inside a `withSpan`, that is the inner span, not the request or job span. Rule 7 has handlers annotate as soon as their input is validated, before any custom span, so this is accepted and said in the pattern rather than having each scope remember its root span.

## Steps

- [x] **1. Reserve the `_trace` payload key**
  - **Goal:** no payload schema can define `_trace`, and handlers never see it, before anything writes it. The build stays green.
  - **Files:** `packages/service-runtime/src/jobs.ts` (a `traceKey = "_trace"` constant; `defineTask`'s `TSchema` constrained so its output can't have `_trace`, e.g. `TSchema extends z.ZodType<{ _trace?: never }>`; `defineTask` throws for an object schema whose shape has `_trace`; `run` removes `_trace` from an object payload before parsing).
  - **Read first:** [background job](../../../../docs/patterns/background-job.md) rule 11; [ADR 0043](../../../../docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md).
  - **Tests:** in `packages/service-runtime/src/jobs.test.ts`: `a payload schema that defines _trace is refused` (with `@ts-expect-error` on the call, and the runtime throw); `a handler never sees _trace, even with a strict schema`.
  - **Check:** `vp check --no-fmt`, then the user runs `! vp test packages/service-runtime/src/jobs.test.ts`.

- [x] **2. `annotate` sets the fields on the active span**
  - **Goal:** annotated fields reach the active span as `arcturus.`-prefixed snake_case attributes, and still reach log lines without the SDK. Sets up the span recorder and the instrumentation list the later steps use.
  - **Files:**
    - `packages/service-runtime/package.json` (the OTel dependencies from Context, each checked under ADR 0020).
    - `packages/service-runtime/src/instrumentations.ts` (new: `instrumentations(): Instrumentation[]`, the http, undici, pg and pino instrumentations, configured once).
    - `packages/service-runtime/src/context.ts` (a `spanAttributes(fields: ContextFields): Attributes` helper, `matchId` → `arcturus.match_id`; `annotate` also calls `trace.getActiveSpan()?.setAttributes(…)`).
    - `packages/service-runtime/test/span-recorder.ts` (new: registers a tracer provider with an `InMemorySpanExporter` and the http and undici instrumentations once per file; exposes the finished spans and a reset).
    - `packages/service-runtime/src/tracing.test.ts` (new).
  - **Read first:** [observability](../../../../docs/patterns/observability.md) rules 7–9; [ADR 0042](../../../../docs/adr/0042-share-one-observability-context-between-logs-and-spans.md); context7 for the `sdk-trace-base` in-memory exporter and the instrumentations' constructors.
  - **Tests:** in `tracing.test.ts`: `annotated fields reach the active span`; `annotated fields reach log lines without the SDK` stays in `context.test.ts` (already there; check it still passes). Start the file with a request to a served app that asserts a server span is recorded at all, so a span recorder registered too late fails loudly here rather than in step 4.
  - **Check:** `vp check --no-fmt`, then `! vp test packages/service-runtime/src/tracing.test.ts packages/service-runtime/src/context.test.ts`.

- [x] **3. Name server spans after the matched route**
  - **Goal:** each request's server span is named `<METHOD> <route>` with `http.route` set, when a route matched.
  - **Files:** `packages/service-runtime/src/service-app.ts` (`requestLogging`: with a matched `route`, `trace.getActiveSpan()?.updateName(…)` and `setAttribute(ATTR_HTTP_ROUTE, route)`).
  - **Read first:** [ADR 0041](../../../../docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md).
  - **Tests:** in `tracing.test.ts`: `a server span is named after the matched route, with http.route set`; `an unmatched request's span keeps its name and has no http.route`.
  - **Check:** `vp check --no-fmt`, then `! vp test packages/service-runtime/src/tracing.test.ts`.

- [x] **4. Jobs continue the trace that queued them**
  - **Goal:** HTTP → job → HTTP is one trace, and a job's retries are sibling spans.
  - **Files:** `packages/service-runtime/src/jobs.ts` (`addJob` writes the active context's `traceparent` and `tracestate`, through the API's W3C propagator, into the payload's `_trace` after `check`; `runJob` extracts it and runs the task in a `SpanKind.CONSUMER` span `process <task name>`, with the job ID and attempt as attributes (messaging semantic conventions where they fit), the exception recorded and status set to error when the attempt fails, ended in every case, with the context scope opened inside the span so `annotate` reaches it).
  - **Read first:** [background job](../../../../docs/patterns/background-job.md) rules 11 and 13; [ADR 0043](../../../../docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md); `packages/service-runtime/test/job-database.ts`.
  - **Tests:** in `tracing.test.ts`, with a served app on the test database and a worker: `HTTP to job to HTTP is one trace` (a route queues a job, the job `fetch`es a second route; the server, consumer, client and second server spans share a trace ID and chain as parents); `a job's retries are sibling spans` (a task that fails once, re-run after its backoff is cleared, two consumer spans with the same parent and their attempts); `annotated fields reach the job's span`. Also `a job queued outside any span starts its own trace`.
  - **Check:** `vp check --no-fmt`, then `! vp test packages/service-runtime/src/tracing.test.ts packages/service-runtime/src/jobs.test.ts`.

- [x] **5. `newTrace` starts a new trace linked to its cause**
  - **Goal:** `addJob(…, { newTrace: true })` puts the job in a new trace, rooted at a `create <task name>` producer span linked to the cause.
  - **Files:** `packages/service-runtime/src/jobs.ts` (`addJob` gains `options?: { newTrace?: boolean }`; with it, starts a `SpanKind.PRODUCER` span `create <task name>` with `root: true` and a link to the active span, ends it at once, and writes its context to `_trace`).
  - **Read first:** [background job](../../../../docs/patterns/background-job.md) rule 12; [ADR 0043](../../../../docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md).
  - **Tests:** in `packages/service-runtime/src/job-tracing.test.ts`: `a newTrace job starts a new trace linked to its cause`; `a newTrace job's retries are siblings in its new trace`.
  - **Check:** `vp check --no-fmt`, then `! vp test packages/service-runtime/src/tracing.test.ts`.

- [x] **6. `withSpan` for slow work nothing else traces**
  - **Goal:** `withSpan(name, fn)` exists as observability rule 15 describes, and its span carries the current context fields.
  - **Files:** `packages/service-runtime/src/context.ts` or a new `src/spans.ts` (`withSpan<T>(name: string, fn: () => Promise<T>): Promise<T>`: starts an active span with `spanAttributes(currentContextFields())`, records a thrown error and sets status to error, ends the span in every case, rethrows); `packages/service-runtime/src/index.ts` (export it).
  - **Read first:** [observability](../../../../docs/patterns/observability.md) rules 14–16.
  - **Tests:** in `tracing.test.ts`: `withSpan's span is a child of the active span and carries the context fields`; `withSpan records a thrown error and ends its span`; `fields annotated inside withSpan reach its span`.
  - **Check:** `vp check --no-fmt`, then `! vp test packages/service-runtime/src/tracing.test.ts`.

- [x] **7. Flush telemetry last at shutdown**
  - **Goal:** graceful shutdown flushes telemetry as its last step, after `onClose`, including in a shutdown that released jobs, inside `shutdownTimeoutMs`.
  - **Files:**
    - `packages/service-runtime/src/telemetry-shutdown.ts` (new: `onTelemetryShutdown(fn: () => Promise<void>): void` and `shutdownTelemetry(): Promise<void>`, a no-op when nothing is registered; a failure is written to stderr, since the logger may already be cut off, and sets `process.exitCode = 1`).
    - `packages/service-runtime/src/server.ts` (`close()` awaits `shutdownTelemetry()` after `runOnClose()`; update the doc comment's shutdown order).
    - `packages/service-runtime/test/fixtures/server.ts` and `service.ts` (register a telemetry shutdown that writes a marker line).
  - **Read first:** [child-process test](../../../../docs/patterns/child-process-test.md); [service composition root](../../../../docs/patterns/service-composition-root.md) rule 17; [plan 13's Notes](./13-job-running-at-shutdown-is-released.md#notes).
  - **Tests:** in `packages/service-runtime/src/server.test.ts`: `telemetry is flushed after onClose`; `telemetry is flushed before the exit that follows released jobs`.
  - **Check:** `vp check --no-fmt`, then `! vp test packages/service-runtime/src/server.test.ts`.

- [x] **8. The real telemetry entry point**
  - **Goal:** `@arcturus/service-runtime/telemetry` starts OpenTelemetry for real: the ESM hook, the resource from the service's `package.json`, the instrumentations, metrics off by default, and its flush registered.
  - **Files:**
    - `packages/service-runtime/src/telemetry.ts` (replace the placeholder and its disable comment: `module.register` of `@opentelemetry/instrumentation/hook.mjs`; read `name` and `version` from the `package.json` in `process.cwd()`, the service's directory under its `dev` and `start` scripts; `new NodeSDK({ resource, instrumentations: instrumentations(), metricReaders: metricReaders(process.env) })`, `start()`, `onTelemetryShutdown(() => sdk.shutdown())`).
    - `packages/service-runtime/src/metric-readers.ts` (new, or inside a non-entry module: `metricReaders(env: NodeJS.ProcessEnv): [] | undefined`), kept out of `telemetry.ts` so a test can import it without starting the SDK.
  - **Read first:** [ADR 0041](../../../../docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md), [ADR 0038](../../../../docs/adr/0038-use-opentelemetry-for-backend-telemetry.md); [service composition root](../../../../docs/patterns/service-composition-root.md) rule 21; context7 for `NodeSDK`'s options and the ESM hook.
  - **Tests:** `packages/service-runtime/src/metric-readers.test.ts`: `metrics are off unless OTEL_METRICS_EXPORTER is set`; `with OTEL_METRICS_EXPORTER set, the SDK reads it`. The rest is proven by the manual check in step 11.
  - **Check:** `vp check --no-fmt`, then `! vp test packages/service-runtime/src/metric-readers.test.ts`, then the user starts the example service once with `! vp run dev` (from `services/example`) and confirms it starts without errors.

- [x] **9. otel-lgtm in Compose**
  - **Goal:** `vp run infra:up` starts otel-lgtm beside Postgres and still waits only for Postgres.
  - **Files:** `compose.yaml` (an `otel-lgtm` service: `grafana/otel-lgtm:<version>@sha256:<digest>`, with a comment on the pin as Postgres has; ports `3300:3000`, `4317:4317`, `4318:4318`; a named volume for its data if the image documents one); `package.json` (`infra:up` → `docker compose up -d && docker compose up -d --wait postgres`).
  - **Read first:** [ADR 0040](../../../../docs/adr/0040-run-otel-lgtm-as-the-local-observability-backend.md), [ADR 0020](../../../../docs/adr/0020-guard-the-dependency-supply-chain.md). The digest needs the registry: if it can't be fetched, ask the developer for it.
  - **Tests:** none.
  - **Check:** the user runs `! vp run infra:up` and opens `http://localhost:3300`.

- [x] **10. Document it**
  - **Goal:** the docs say where to open Grafana and find traces and logs, and every pattern names this ticket's exemplars.
  - **Files:**
    - `docs/develop/local-development.md` (a "Traces and logs" section: Grafana on 3300, where to find a trace in Tempo and its log lines in Loki, and that services run normally without it).
    - `docs/patterns/observability.md` (rule 15's `withSpan` carries the context fields; that `annotate` inside a `withSpan` reaches the inner span only; exemplars for `withSpan`, span attributes in `annotate`, and server span naming).
    - `docs/patterns/background-job.md` (exemplars for rules 11–12: `addJob` and `runJob` in `jobs.ts`).
    - `docs/patterns/service-composition-root.md` (exemplars for rules 17 and 21: the flush in `server.ts` and the entry point in `telemetry.ts`).
    - `packages/service-runtime/README.md` (the telemetry entry point section, `withSpan`, `addJob`'s `newTrace`).
  - **Read first:** the `writing-docs` skill.
  - **Tests:** none.
  - **Check:** `vp check --no-fmt` and `vp fmt` on the changed docs.

**11. Acceptance criteria**, checked at the test boundary:

- [x] `vp run infra:up` starts otel-lgtm, digest-pinned, with Grafana on port 3300 and OTLP on 4317 and 4318. `infra:up` still waits only for Postgres: proven by step 9's check and `compose.yaml`.
- [x] Manual check, recorded in the pull request: with `vp run dev` running, sending one message produces a single trace in Grafana with the request, queries, the job, the outbound `fetch` and the inbox request, with log lines linked: the developer runs it and records it in the PR.
- [x] Server spans are named after the matched route, with `http.route` set: proven by `a server span is named after the matched route, with http.route set` in `packages/service-runtime/src/tracing.test.ts`.
- [x] Metrics are off unless `OTEL_METRICS_EXPORTER` is set, without the service writing to `process.env`: proven by `metrics are off unless OTEL_METRICS_EXPORTER is set` in `packages/service-runtime/src/metric-readers.test.ts`.
- [x] The runtime's own tests, using an in-memory span exporter, show that:
  - [x] HTTP → job → HTTP is one trace: proven by `a request, the job it queues and the request the job makes are one trace` in `packages/service-runtime/src/job-tracing.test.ts`;
  - [x] a `newTrace` job starts a new trace with a link to its cause: proven by `a newTrace job starts a new trace linked to its cause` in `job-tracing.test.ts`;
  - [x] retries appear as sibling spans: proven by `a job's retries are sibling spans` in `job-tracing.test.ts`;
  - [x] annotated fields reach the span: proven by `annotated fields reach the active span` in `tracing.test.ts` and `annotated fields reach the job's span` in `job-tracing.test.ts`.
- [x] No payload schema can define the reserved trace key, and handlers never see it: proven by `a payload schema that defines _trace is refused` and `a handler never sees _trace, even with a strict schema` in `packages/service-runtime/src/jobs.test.ts`.
- [x] Telemetry is flushed last at shutdown: proven by `telemetry is flushed after onClose` and `telemetry is flushed before the exit that follows released jobs` in `packages/service-runtime/src/server.test.ts`.
- [x] The local development guide says where to open Grafana and where to find traces and logs: `docs/develop/local-development.md`, step 10.

## Notes

- 2026-12-06: Dependencies differ from Context. OTel's SDK 3.x merged `sdk-trace-base` and `sdk-trace-node` into `@opentelemetry/sdk-trace` (its `TracerProvider` takes `spanProcessors`, and `SimpleSpanProcessor` takes `{ exporter }`), so that is the one dev dependency. `@opentelemetry/core` is added too, for `W3CTraceContextPropagator`: `addJob` writes and `runJob` reads `_trace` with it directly, not through the global propagator, which does nothing without the SDK and which `OTEL_PROPAGATORS` could change, while ADR 0043 stores W3C `traceparent`. Versions: `sdk-node` and `instrumentation` 0.301.2, the 3.x core packages 3.1.1. The developer ran `vp add`, because pnpm's store is read-only in Claude's sandbox.
- 2026-12-06: Instrumentations patch a module only when it's next required or imported through a hook, so `test/span-recorder.ts` requires `node:http` once after registering them. The http instrumentation patches shared objects (`Server.prototype.emit`, the request functions), which Vitest's earlier ESM import of `node:http` also sees; `fetch` is reported through `diagnostics_channel` and needs no patch.
- 2026-12-06: Step 3 moved `requestLogging` from `service-app.ts` into its own `src/request-logging.ts`, because the OTel imports took `service-app.ts` past `import/max-dependencies` (10). Step 10 points the observability pattern's request-logging exemplar there.
- 2026-12-06: Step 4 put the job tests in a new `src/job-tracing.test.ts`, because one file past `import/max-dependencies` couldn't hold them with the server-span tests. Their shared helpers are in `test/`: `serveApp` in `serve-app.ts`, and `spanNamed` and `parentOf` in `span-recorder.ts`. `runQueuedJobs` moved from `jobs.test.ts` into `test/job-database.ts`. The HTTP → job → HTTP test is named `a request, the job it queues and the request the job makes are one trace` (titles must start lowercase). Step 5's tests and the criteria point at the new file.
- 2026-12-06: Step 4 put the trace handling in `src/job-trace.ts` (`traceKey`, `withTraceContext`, `withoutTraceKey`, `inJobSpan`, `recordFailure`), to keep `jobs.ts` under the import limit; step 5's producer span belongs there. The consumer span's job ID, task name and attempt come from the existing `annotate` call, so they are `arcturus.job_id`, `arcturus.task_name` and `arcturus.attempt`; the incubating messaging attributes aren't used. A domain error leaves the span's status unset, since the job completes; any other failure is recorded on it.
- 2026-12-06: `addJob`'s fourth parameter, `options: AddJobOptions = {}`, has an `eslint/max-params` disable comment, because ADR 0043 and background-job rule 12 set the signature `addJob(connection, task, payload, { newTrace: true })`. The review may weigh it against an options object.
- 2026-12-06: Step 6 put `withSpan` in a new `src/spans.ts`, with the runtime's one `tracer` and `recordFailure`, which `job-trace.ts` now imports. `inJobSpan` records whatever an attempt throws, so `runJob` no longer touches the span: a domain error still goes unrecorded, because `runJob` returns after logging it.
- 2026-12-06: Deviation in step 7: a telemetry shutdown that fails is logged with `log` at `error`, and doesn't set `process.exitCode = 1`, unlike the plan. The logger still writes to stdout after the SDK has shut down, and a collector that is down mustn't make every shutdown look failed, since ADR 0040 says services run normally without it. The fixtures register a flush that waits 100 ms and then logs `telemetry flushed`, so the existing shutdown-order tests in `server.test.ts` now end with that line too.
- 2026-12-06: Step 8 differs from the plan in three small ways. `metricReaders(env)` returns the option itself, `{ metricReaders: [] }` or `{}`, because `exactOptionalPropertyTypes` refuses `metricReaders: undefined`. `service.version` is set only when the `package.json` has a `version`, which the example service's, like most private workspace packages, doesn't. And `telemetry.ts` imports `telemetry-shutdown.ts` dynamically, after `sdk.start()`, because it loads the logger, and so pino, which must load after the SDK to be patched.
- 2026-12-06: Smoke test in Claude's sandbox, from `services/example` with the console trace exporter: the entry point loads under type stripping through the workspace symlink, a log line inside a `withSpan` carries `trace_id` and `span_id` (so the ESM hook patches pino), and `service.name` is `@arcturus/example-service`.
- 2026-12-06: Follow-up: `module.register`, which OpenTelemetry's `@opentelemetry/instrumentation/hook.mjs` needs, is deprecated in Node 26 in favour of `module.registerHooks()`. `telemetry.ts` keeps it behind a disable comment. import-in-the-middle 3.7 already ships `register-hooks.mjs`; move to it once OpenTelemetry supports it (idea) → [idea](../../../ideas/start-opentelemetry-with-module-register-hooks.md)
- 2026-12-06: Step 9 pins `grafana/otel-lgtm:0.42.0`, the `latest` the developer pulled on this date (Docker Hub was refused in Claude's sandbox), with a named volume at `/data`, where the image's README says each component writes.
- 2026-12-06: Step 10 also links the example service's README to the new "Traces and logs" section. The Grafana steps (Explore, the Tempo and Loki data sources, the `admin` login, the `trace_id` query) come from the otel-lgtm README through context7, not from a running Grafana: the manual check should confirm them, and fix the guide if they differ.
- 2026-12-06: The manual check found graphile-worker's polling (`get_job` every few seconds) and pool connects each recorded as a root trace, burying the real ones in Tempo. The pg instrumentation now has `requireParentSpan: true`, so only queries inside a request, job or `withSpan` are traced. A fix to step 8, in a new commit.
- 2026-12-06: Manual check passed, for the pull request. `vp run infra:up` started otel-lgtm and Postgres and waited only for Postgres, and `vp run dev` started the example service with the telemetry entry point. One message sent to `POST /messaging/send-message` produced one trace, `72d7f455bc414468d14c52f0513d7688`, of 20 spans: the server span `POST /messaging/send-message` with its `pg` queries (`add_job` among them); its child `process messaging.deliver-message` (consumer), with its own queries and the outbound `POST` client span; and under that, `POST /inbox/receive-message` (server) with its queries. In Loki, both `request completed` lines carry the trace's `trace_id` and their own server span's `span_id`, from `@opentelemetry/instrumentation-pino`, and the inbox line carries the annotated `messageId`. So `pg` and pino are patched under type stripping, `fetch` is instrumented, and the ESM hook works through `--import`. The local development guide's Tempo and Loki steps matched.
- 2026-12-06: The first test run failed 9 tracing tests, one cause: `test/span-recorder.ts` called `trace.disable()` before registering its provider, which left every tracer taken from the API earlier (the runtime's, taken when `spans.ts` loads, and one taken while a `describe` was collected) forwarding to a provider that no longer existed. The recorder now registers without disabling, and throws if a provider is already registered. The other 92 tests passed, `jobs.test.ts`, `server.test.ts` and `metric-readers.test.ts` among them.
- 2026-12-06: Possible pattern: in-process span tests, with `recordSpans`, `spanNamed` and `parentOf` from `packages/service-runtime/test/span-recorder.ts` → dropped: only the runtime's own tests assert on spans; revisit if service tests start to.
- 2026-12-06: After review R1.1: the telemetry flush at shutdown has a 2 s time limit (`telemetryFlushTimeLimitMs`). With the collector down, OTLP export retries `ECONNREFUSED` for about 8 s, which pushed a shutdown with a job still running past `shutdownTimeoutMs`. A flush that runs out of time is logged at `warn`, and `startServer` then exits at once, keeping the exit code, because the exporter's retry timers aren't unref'd and would hold the process open.
