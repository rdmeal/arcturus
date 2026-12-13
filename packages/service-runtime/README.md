# @arcturus/service-runtime

What every service shares at run time: the app skeleton with request logging, health checks and error handling, the domain errors and request validation, the database wrapper, background jobs and their worker, the clock, the logger and its context fields, server start-up and graceful shutdown, settings parsing, and the OpenTelemetry entry point. Each service still owns its own configuration schema and wires its own dependencies.

How a service is put together with it is in the [service composition root](../../docs/patterns/service-composition-root.md) pattern, and how to log and annotate is in the [observability](../../docs/patterns/observability.md) pattern.

## Exports

### Server, settings and clock

#### `startServer({ app, port, shutdownTimeoutMs?, jobGracePeriodMs?, worker?, onClose? })`

Serves `app` on `port` (`0` picks a free one) and resolves to `{ port, close }` once it's listening. It handles SIGTERM and SIGINT from the moment it's called. On either, it stops accepting connections and, at the same time, drains requests in flight and stops `worker`, giving its jobs `jobGracePeriodMs` to finish before they're released (see `startWorker`). Then it runs `onClose`, such as closing the database pool, even if the worker failed to stop, and last it flushes and shuts down telemetry, waiting at most 2 seconds for it, since with the collector down the exporter retries for about 8. A failure of any of them is logged at `error`, and a flush that runs out of time at `warn`; neither changes the exit code. If it can't listen, such as when the port is in use, it stops `worker`, runs `onClose`, flushes telemetry and rejects. If a signal shuts it down before it's listening, it resolves to nothing instead, because that's a clean stop.

After a signal, it exits with 0 when nothing is left running, or 1 if the worker failed to stop, `onClose` failed or shutting down takes longer than `shutdownTimeoutMs` (10 seconds by default). If the worker released jobs, or the flush ran out of time, it exits as soon as the flush is over, so that nothing still running holds the process open. With a `worker`, `jobGracePeriodMs` (5 seconds by default) must be less than `shutdownTimeoutMs`, or `startServer` throws, so that jobs can be released before the time limit.

#### `parseSettings(schema, source)`, `logSettings`, `apiPageSettings` and `ConfigError`

`parseSettings` validates `source` (usually `process.env`) against a zod schema and returns the parsed settings. On failure it throws a `ConfigError` that names each bad setting. `logSettings` holds `LOG_LEVEL` (default `info`) and `LOG_FORMAT` (default `json`), and `apiPageSettings` holds `API_PAGE_ENABLED` (a boolean such as `true` or `false`, default `false`), each to spread into a service's settings schema. A service passes `API_PAGE_ENABLED` to `createServiceApp` to serve its API page.

#### `Clock` and `systemClock`

`Clock` is the `clock` dependency's type, with `now(): Date`. `systemClock` reads the system time; `main.ts` passes it, and tests pass a fixed clock instead.

### App

#### `createApiApp()` and `createRoute(config)`

`createApiApp()` returns the `OpenAPIHono` app every route is registered on, with `app.openapi(routeConfig, handler)`. Its validation hook turns a request that fails a route's schemas into a 400 problem-details answer with the code `invalid-request` and an `issues` list of `{ path, code, message }`. Area routers and the service's `createApp` chain onto it too, and lint forbids building a plain `Hono` app, because its routes would be missing from the OpenAPI document. `createRoute(config)` is the library's `createRoute`, except that a request body must be `required: true`: without it a request with no body skips validation. Services import it from here, never from `@hono/zod-openapi`. How routes are written is in the [vertical slices](../../docs/patterns/vertical-slice.md) pattern.

#### `problemResponses(...statuses)`

Returns the `application/problem+json` responses, with the schema of `ProblemDetails`, for the statuses a route can answer with an error: `...problemResponses(400, 404)` in a route's `responses`. They describe the route in the OpenAPI document; the client's error types come from `WithProblemDetails`.

#### `createServiceApp({ db?, worker?, apiPage? })`

Returns the `createApiApp()` app every service's `createApp(deps)` starts from, and chains its routers onto. It installs, in this order:

- **request logging:** one `"request completed"` line per request, with `method`, `route` (the matched route pattern, left out when nothing matched), `status` and `durationMs`. It's at `info`, or at `debug` for the health endpoints. Each request also gets its own scope for `annotate`, and when a route matched, its server span is named `<METHOD> <route>` and given `http.route`.
- **the health endpoints:** `GET /health/live`, which always answers `{ status: "live" }`, and `GET /health/ready`. Readiness checks only the service's own database and job worker, when they are passed: it answers `503 { status: "not-ready" }` when `select 1` fails or the worker isn't running, and `{ status: "ready" }` otherwise.
- **the error handler:** every error a route throws becomes RFC 9457 problem details, sent as `application/problem+json`. A domain error answers its category's status and is logged at `debug`; a request validation failure answers 400; anything else answers a generic 500 and is logged at `error`. How handlers use it is in the [error handling](../../docs/patterns/error-handling.md) pattern.

With `apiPage: { enabled: true, title }`, it also serves `GET /openapi.json`, the app's OpenAPI 3.1 document titled `title`, generated on each request so it lists the routes chained on later; `GET /docs`, a [Scalar](https://scalar.com/) API page that loads it; and `GET /docs/scalar.js`, Scalar's bundle from the installed `@scalar/api-reference` package. The page loads nothing from another origin, and Scalar's telemetry is off. Without `apiPage`, or with `enabled: false`, none of the three exists. They're left out of the app's type, so the RPC client never sees them. A service passes `enabled` from its `API_PAGE_ENABLED` setting (`apiPageSettings`); why it's behind a flag is in [Serve a Scalar API page only when a config flag is on](../../docs/adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md).

Why every service starts from it is in [Build every service's app from one runtime factory](../../docs/adr/0049-build-every-services-app-from-one-runtime-factory.md).

### Errors

#### `DomainError`, `NotFoundError`, `ConflictError` and `RuleViolationError`

The domain error categories, each constructed with `(code, message)`: a kebab-case code the client translates, and a message written for the client. `DomainError` is the abstract base, never thrown itself. The error handler answers them with 404, 409 and 422. A thrown domain error rolls back any open transaction.

#### `ProblemDetails`, `ProblemIssue` and `WithProblemDetails<App>`

`ProblemDetails` is the error body's type: `type` (always `about:blank`), `title`, `status`, `detail`, `code` and, for validation failures, `issues`, a list of `ProblemIssue`. `WithProblemDetails<App>` adds that body to every route of an app's type for the RPC client, for the statuses 400, 404, 409, 422 and 500. A service's `AppType` is `WithProblemDetails<ReturnType<typeof createApp>>`.

### Database

#### `createDatabase({ connectionString, lockTimeoutMs?, statementTimeoutMs? })` and `Database`

Opens a Slonik pool and resolves to `{ db, close }`. It connects straight away, so it rejects when the database is unreachable. `close` ends the pool; pass it to `startServer`'s `onClose`.

`db` is a `Database`, with only two methods: `transaction(routine)` runs `routine` with a connection inside a transaction, and `read(routine)` with a pooled connection outside one. It has no query methods of its own. Every connection has a lock timeout (5 seconds by default) and a statement timeout (30 seconds). Every row a query returns is validated against its `sql.type` schema, `timestamp` and `timestamptz` columns are read as `Date`, and a query on another connection while a transaction is open in the same request throws. How handlers use it is in the [database transactions](../../docs/patterns/database-transaction.md) pattern.

#### `sql` and the connection types

Slonik's SQL tag, with a `void` type alias for statements that return no rows (`sql.typeAlias("void")`), and the types `CommonQueryMethods`, `DatabasePoolConnection` and `DatabaseTransactionConnection`. Services import these from here, never from Slonik. How queries are written is in the [vertical slices](../../docs/patterns/vertical-slice.md) pattern.

### Jobs

#### `defineTask(name, payloadSchema, handler)` and `TaskDefinition`

Defines a background job's task, as a `TaskDefinition<Deps, Payload>`, where `handler(deps, payload)` receives the payload parsed with `payloadSchema`. The name is stored with every job, so it never changes once a job has been queued. The payload key `_trace` is reserved for trace context: a schema whose type names it doesn't type check, an object schema that defines it throws, and it's removed from the payload before it's parsed, so handlers never see it. How a job slice is written is in the [background jobs](../../docs/patterns/background-job.md) pattern.

#### `addJob(connection, task, payload, { newTrace? })` and `AddJobOptions`

Queues a job for `task` on a transaction's connection, through `graphile_worker.add_job()`, so it commits or rolls back with the transaction. The payload is typed by the task's schema, and checked against it before it's queued: a payload that doesn't match throws a `ZodError`.

It stores the active trace context, as W3C `traceparent` and `tracestate`, under the payload's `_trace` key, so the job continues the trace that queued it. With `newTrace: true`, the job starts a new trace instead: a `create <task name>` producer span, linked to the active span, is the new trace's root. When to use it is in the [background jobs](../../docs/patterns/background-job.md) pattern, and why in [Trace each decision through jobs as its own trace](../../docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md) and [Root a new-trace job in a producer span](../../docs/adr/0057-root-a-new-trace-job-in-a-producer-span.md).

#### `createTaskList(tasks, deps)`, `TaskList` and `workerLogger`

Builds a `TaskList` from task definitions, each running its handler with `deps`. `tasks` is a non-empty tuple, so a service's task registry keeps its tuple type with `as const`, and an empty list fails the type check. A `TaskList` is graphile-worker's task list, branded so that only `createTaskList` makes one: a hand-written object, such as `{}`, isn't one. It throws if two tasks share a name. Each attempt of a job runs in a consumer span, `process <task name>`, that continues the trace stored by `addJob`, so retries are sibling spans. While it runs, its log lines carry `jobId`, `taskName` and `attempt`, and so does its span, as `arcturus.job_id`, `arcturus.task_name` and `arcturus.attempt`. An error the attempt throws is recorded on the span; a domain error isn't, since the job completes. A payload that doesn't match the task's schema fails the job. A `DomainError` from the handler is logged at `warn` with its `code`, and the job completes without retrying; any other error is logged, at `warn` if the job will be retried and `error` on its last attempt, then rethrown, so graphile-worker retries the job with backoff. A job that was released at shutdown is logged only at `debug` if its code fails afterwards. `workerLogger` sends graphile-worker's lines to `log`, with its `info` lines and its own line for a failed attempt at `debug`, for code that runs jobs without `startWorker`. It keeps only the error from a line's data, so a job's payload is never logged. `startWorker` gives each worker a logger that works the same way.

#### `startWorker({ connectionString, taskList, concurrency? })`, `Worker` and `defaultJobGracePeriodMs`

Starts graphile-worker on the service's database, without its own signal handlers, running up to `concurrency` jobs at once (5 by default), and resolves to a `Worker` with `isRunning()`, `stop()` and `hasReleasedJobs()`. `taskList` is a `TaskList` from `createTaskList`, so it always has a task: graphile-worker fails every worker of a pool with none. `isRunning()` turns false when `stop()` is called, or if the worker stops by itself, which is logged at `error`.

`stop({ gracePeriodMs? })` stops taking jobs and gives the jobs in progress `gracePeriodMs` to finish (`defaultJobGracePeriodMs`, 5 seconds, by default). Any still running then are released: they're handed back to the queue with their attempt counted, to run again after graphile-worker's normal backoff. Each is logged once at `warn`, with `jobId`, `taskName` and `attempt`, or at `error` if it was on its last attempt, because graphile-worker then never runs it again. graphile-worker's own errors about the release go to `debug`. Releasing a job can't stop its code, which carries on until the process exits. `stop()` resolves once the worker's pool has closed, and `hasReleasedJobs()` is then true if it released any. Pass the worker to `startServer`, which stops it.

#### `openWorkerPool(connectionString, { max? })`

A `pg` pool for graphile-worker, of up to `max` connections (10 by default), which listens for the errors of its idle connections and of those in use. Pass it as graphile-worker's `pgPool` option, or pass a client from it, as the test harness does with `runTaskListOnce`, and `await pool.end()` afterwards. graphile-worker ends a pool it opens itself without waiting, after it has stopped listening for the pool's errors, so a connection the database drops then throws outside any handler.

### Observability

#### `log` and `configureLog(options)`

`log` is the one pino logger every service imports. Until it's configured, it writes JSON at `info` to stdout. An error logged as `err` keeps only the fields in [Observability](../../docs/patterns/observability.md) rule 13, so a row or a body on it is never logged.

`configureLog({ level, format, destination? })` sets its level and format (`json` or `pretty`), and optionally where it writes instead of stdout. `main.ts` calls it with the service's `config.log` before creating anything else.

#### `annotate(fields)`

Adds `fields` (string, number or boolean values) to every later log line of the current request or job, and to the active span, with each name prefixed `arcturus.` and in snake case (`matchId` becomes `arcturus.match_id`). Outside a request or job, only the span gets them. It works with or without the OpenTelemetry SDK running. See [Share one observability context between logs and spans](../../docs/adr/0042-share-one-observability-context-between-logs-and-spans.md).

#### `withSpan(name, fn)`

Runs `fn` in a span of its own, a child of the active span, for slow work that no request, job, query or outbound call span already covers. The span starts with the fields annotated so far, records an error `fn` throws, and always ends. How to name it is in the [observability](../../docs/patterns/observability.md) pattern.

### Telemetry

#### `@arcturus/service-runtime/telemetry`

The entry point a service's `dev` and `start` scripts load with `node --import`, before any application code. It registers OpenTelemetry's ESM hook, so modules are patched as they load, then starts the SDK:

- with `service.name` and `service.version` from the `package.json` in the folder the service runs from (the version only if it has one);
- with only the instrumentations for incoming and outgoing HTTP, Node's `fetch`, `pg` and pino;
- with metrics off unless `OTEL_METRICS_EXPORTER` is set;
- otherwise configured by the standard `OTEL_*` variables, which the SDK reads itself. Locally none is needed: OTLP goes to `localhost:4318`, otel-lgtm's port.

`startServer` flushes and shuts it down at the end of a graceful shutdown. A service started without it runs normally, without telemetry, as the tests do. See [Start OpenTelemetry from service-runtime with Node's --import](../../docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md).

## Testing

From the repository root, with Docker running, `vp test packages/service-runtime`. The database and job tests use their own databases from [`@arcturus/test-database`](../test-database/README.md). The shutdown tests start a real server from `test/fixtures/server.ts`, and the job release tests a real service with a worker and database pool from `test/fixtures/service.ts`, following the [child process test](../../docs/patterns/child-process-test.md) pattern. The tracing tests run in-process, with `test/span-recorder.ts`, which records spans in memory with the HTTP and `fetch` instrumentations; the `pg` and pino instrumentations and the ESM hook need `--import`, so no test here covers them.
