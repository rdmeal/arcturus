---
type: pattern
summary: Use when creating a service or adding a dependency or setting to one — config loaded and validated only in config.ts, deps built in main.ts and passed to createApp(deps), lifecycle, health and telemetry from service-runtime.
tags: [backend]
---

# Service composition root

Every service builds its dependencies by hand in one place, at startup, and passes them down as a plain object. There is no DI container: the dependency graph is ordinary code, checked by the compiler. Configuration is loaded and validated in one module, so nothing else knows where a setting came from.

## When to use it

- Creating a new service: a platform service, a game service or an agent service.
- Adding a dependency to an existing service: a client for another service, a clock.
- Adding a setting to an existing service.

## Rules

### Files

1. A service's top-level files are `src/main.ts`, `src/config.ts`, `src/app.ts` and, if it has jobs, `src/tasks.ts`. Everything else is in areas and slices (see [Vertical slices](./vertical-slice.md)).

### Configuration

2. `src/config.ts` holds one zod schema for the service's configuration and exports two functions. `loadConfig()` loads the env files, reads the environment (and, for the tournament runner, the operator config file), validates everything with the schema, failing fast with readable messages, and returns a typed, frozen config object. `parseConfig(source)` validates a plain object and touches no files or environment, so tests use it.
3. Nothing outside `config.ts` reads `process.env`, an env file or the config file. `main.ts` calls `loadConfig()` once, and code that needs a setting gets it through `deps.config`. The one exception is the OpenTelemetry SDK, which reads OTel's standard `OTEL_*` variables itself (rule 21). Never add other settings to it.
4. Env files are loaded with dotenv into a plain object (`processEnv: {}`, `quiet: true`), never into `process.env`. Validate the file values with the real environment laid over them, so the precedence is: real environment variables, then `.env`, then `.env.development`.
5. Find the env files from the service's package folder (`import.meta.dirname`), never from `process.cwd()`. A missing file is skipped. Never check `NODE_ENV` to decide whether to load them.
6. Every service with settings commits a `.env.development` holding every value it needs to run locally, so it starts straight after a clone. Personal overrides go in a git-ignored `.env` in the same folder.
7. Required settings have no defaults in the schema. Local values, such as the tournament runner's path to the example operator config, go in `.env.development`, so a deployment that forgets a setting fails at startup instead of running with a local value.
8. An optional setting may have a default in the schema only when that value is right in every deployment, so forgetting it does no harm. `LOG_LEVEL` defaults to `info` and `LOG_FORMAT` to `json`. A service's `.env.development` sets `LOG_FORMAT=pretty`. A service spreads `apiPageSettings` from `service-runtime` into its schema as it does `logSettings`. Its `API_PAGE_ENABLED` defaults to `false`, because a deployed service exposes no API page, and `.env.development` sets it to `true` ([ADR 0072](../adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md)). The config then carries `apiPage: { enabled }`, which `createApp` passes to `createServiceApp` with the service's name as `title`.
9. Secrets come from environment variables or mounted files. Never put one in a config file or in `.env.development`, whose values are committed.
10. A service's local port is allocated in the ports table in [Local development](../develop/local-development.md). The port in `.env.development` has a comment linking to that table.

### Dependencies

11. `main.ts` creates every dependency: the database (`service-runtime`'s wrapper, see [Database transactions](./database-transaction.md)), the clock, and a client for each service it calls. It then calls `createApp(deps)` and starts the HTTP server and the job worker through `service-runtime`. Before creating anything, it passes `config.log` to `configureLog`. If `loadConfig()` throws a `ConfigError`, `main.ts` logs it with `log.fatal` and sets `process.exitCode = 1`.
12. `src/app.ts` defines the `Deps` interface, listing every dependency, and `createApp(deps)`, which starts from `service-runtime`'s `createServiceApp()`, chains each area's router onto it and returns the Hono app. `createServiceApp()` returns the `OpenAPIHono` app, built by `createApiApp()`, that every service chains onto, and installs request logging, the health endpoints and the error handler, so `createApp` never starts from `new Hono()` (lint forbids it) and never mounts those itself. `createApp` carries the disable comment that every Hono app builder does ([Vertical slices](./vertical-slice.md) rule 10). It exports `AppType` for the RPC client, as `WithProblemDetails<ReturnType<typeof createApp>>` ([Error handling](./error-handling.md) rule 8).
13. Dependencies reach slices only through factories: route factories, task definitions and handlers take `deps` as an argument. Never use Hono context variables or module-level singletons for dependencies. The one exception is the logger, which code imports from `service-runtime` (see [Observability](./observability.md)).
14. Time comes from a `clock` dependency with `now()`, so tests can fix it. Code never calls `new Date()` or `Date.now()` for a time its logic uses.
15. Every outbound call to another service goes through a client in `deps`. Nothing below a handler builds its own `fetch` call. Every call a client makes has a timeout well below the shutdown limit (rule 17), so that a slow neighbour neither holds up a job for long nor outlasts a shutdown. (What these clients look like is decided with the protocols.)

### Lifecycle and health

16. The HTTP server and the job worker run in the same process, started from the same `main.ts`.
17. Lifecycle comes from `packages/service-runtime`: starting the server, graceful shutdown on SIGTERM and SIGINT (stop accepting connections, drain requests in flight while the worker stops, giving its jobs a grace period and then releasing any still running, end the pool, then flush and shut down telemetry, giving it at most 2 seconds so a collector that is down can't hold the shutdown up, all within a hard timeout), and the health endpoints, mounted by `createServiceApp()`. Services don't write their own. With the API page flag on, it also serves `GET /openapi.json` (the OpenAPI document, built on each request so it lists every route chained on later), `GET /docs` (the Scalar page) and `GET /docs/scalar.js` (Scalar's bundle from the installed package); with it off all three answer `404`. They are registered unchained, so they stay out of `AppType`, and the `/health/*` routes are in the document. Each service's API test asserts `expect(undocumentedRoutes(app)).toStrictEqual([])`, with `undocumentedRoutes` from `service-testing`, which fails when a route is mounted on a plain Hono app and so missing from the document. The details are in the [`service-runtime` README](../../packages/service-runtime/README.md). `service-runtime` doesn't load config; each service owns its schema.
18. Every service exposes `/health/live`, which checks nothing and answers if the process is up, and `/health/ready`, which checks only the service's own database and worker. Neither checks other services, so one service going down never marks the others unready. Neither is exposed through the reverse proxy. Both are real routes, so they appear in the OpenAPI document.
19. A service without a database (most agent services) uses only the server, shutdown and health parts of `service-runtime`. Its readiness then checks nothing.
20. A service with a database but no tasks has no `src/tasks.ts` and starts no worker: `createTaskList` takes only a non-empty list, and `startWorker` only a task list that `createTaskList` built ([Background jobs](./background-job.md) rule 4). Its `main.ts` passes no worker to `createServiceApp` or `startServer`, so its readiness checks only its database.

### Telemetry

21. A service's `dev` and `start` scripts run `node --import @arcturus/service-runtime/telemetry src/main.ts`, so OpenTelemetry starts before any application code loads. The entry point takes the service's name and version from its `package.json`, so a service adds no telemetry settings of its own. Every service uses it, with or without a database.

## Exemplar

The example service, which is temporary:

- `services/example/src/config.ts`, `parseConfig` and `loadConfig`: the schema with `logSettings`, `apiPageSettings`, `DATABASE_URL` and `DELIVERY_URL`, the frozen camelCase config, and the env files loaded from the package folder into a plain object.
- `services/example/src/app.ts`, `Deps` and `createApp`: `Deps` with the config, the database, the clock, the inbox client and the worker, `TaskDeps`, which leaves out the worker because it can't start before its tasks exist, the app started from `createServiceApp({ db, worker, apiPage })`, whose API page takes the service's name as its title, with the `messaging` and `inbox` routers chained on, and `AppType`.
- `services/example/src/main.ts`: `loadConfig()`, `configureLog`, `createDatabase`, `systemClock`, the inbox client, `startWorker` with the task list, `startServer` given the worker to stop and the pool to close through `onClose`, and a `ConfigError` logged as fatal.
- `services/example/src/api-page.test.ts`: the `undocumentedRoutes` guard, and the document and page served with the flag on.
- `services/example/package.json`: the `dev` and `start` scripts with the telemetry `--import`.
- `packages/service-runtime/src/telemetry/telemetry.ts`: the telemetry entry point, which takes the service's name and version from its `package.json` (rule 21).
- `packages/service-runtime/src/app/api-page.ts`: the document, page and bundle routes behind the flag.
- `packages/service-runtime/src/server.ts`, `startServer`: the shutdown order, with telemetry flushed last (rule 17).

## Related

- [Build every service with Hono, wired by hand](../adr/0009-build-every-service-with-hono.md)
- [Build every service's app from one runtime factory](../adr/0049-build-every-services-app-from-one-runtime-factory.md)
- [Load configuration only in each service's config module](../adr/0031-load-configuration-only-in-each-services-config-module.md)
- [Start OpenTelemetry from service-runtime with Node's --import](../adr/0041-start-opentelemetry-from-service-runtime-with-import.md)
- [Serve a Scalar API page only when a config flag is on](../adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md)
- [Log with pino, to stdout and OTLP](../adr/0039-log-with-pino-to-stdout-and-otlp.md)
- [Code principles](../develop/code-principles.md): rules 11 (configuration enters at the top) and 12 (don't over-configure).
- [Observability](./observability.md)
- [Vertical slices](./vertical-slice.md)
- [Database transactions](./database-transaction.md)
- [Background jobs](./background-job.md)
- [Database migrations](./database-migration.md): the migration scripts read the same env files.
