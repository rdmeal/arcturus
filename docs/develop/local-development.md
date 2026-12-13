---
type: guide
---

# Local development

How to run Arcturus on your own machine while working on it, once your clone is set up. This guide holds only what you do repeatedly; one-time setup belongs in [Getting started](./getting-started.md).

Docker Compose runs the infrastructure, and every service runs on your machine in watch mode, so a change to a service restarts it straight away. The reasons are in [Run infrastructure in Compose and services on the host](../adr/0030-run-infrastructure-in-compose-and-services-on-the-host.md).

> **Status:** this describes the setup being built with the first services. So far, `vp run infra:up` and `vp run infra:down` run Postgres and otel-lgtm, and the tournament runner and the temporary example service run with their database scripts. The web frontend and the other services don't exist yet.

## Before you start

Set up your clone with [Getting started](./getting-started.md), including Docker.

## What runs where

| Where             | What                                                                        |
| ----------------- | --------------------------------------------------------------------------- |
| Docker Compose    | Postgres, with a role, a database and a shadow database for each service    |
| Docker Compose    | otel-lgtm: Grafana, with the traces and logs every service sends            |
| Your machine      | Every service, each in Node's watch mode                                    |
| Vite's dev server | The web frontend, which forwards `/api/*` to the tournament runner          |
| Your browser      | Game replay pages, opened on their game service's own port (its own origin) |

There is no reverse proxy locally.

## Running the stack

1. Start the infrastructure: `vp run infra:up`. It waits until Postgres is healthy, but not for otel-lgtm, which no service needs to start.
2. Start every service and the web frontend: `vp run dev`. Each service brings its database up to date with the committed migrations before it starts.
3. Open the web frontend at `http://localhost:5173`.

To run a single service instead, use `vp run --filter <package> dev`. Stop the infrastructure with `vp run infra:down`.

## Traces and logs

Every service sends its traces and logs to otel-lgtm, which Compose runs with the rest of the infrastructure. Open Grafana at `http://localhost:3300`; if it asks you to log in, use `admin` and `admin`. Why it's there is in [Run grafana/otel-lgtm as the local observability backend](../adr/0040-run-otel-lgtm-as-the-local-observability-backend.md).

- **Traces:** in **Explore**, choose the **Tempo** data source, and search by service name (the service's package name, such as `@arcturus/example-service`). A request's trace holds its queries, the jobs it queued, their outbound calls, and the requests those calls caused in other services.
- **Logs:** in **Explore**, choose the **Loki** data source, and query by service name: `{service_name="@arcturus/example-service"}`. Every line written inside a request or job carries `trace_id` and `span_id`, so `{service_name="@arcturus/example-service"} | trace_id="<id>"` finds a trace's lines.
- **By domain ID:** the IDs a handler annotates, such as `matchId`, are on its log lines and, as `arcturus.match_id`, on its spans, so a match's traces and logs can be found together.

Services run normally while otel-lgtm is down, and their logs still go to the terminal. Anything sent while it's down is lost. How code logs and adds spans is in the [observability](../patterns/observability.md) pattern.

## API pages

Every service serves an API page, where you can see each endpoint with its schemas and send requests to it. Open `http://localhost:<port>/docs`, with the service's port from [the ports table](#ports), such as `http://localhost:3900/docs` for the example service. Its OpenAPI document is at `/openapi.json` on the same port. Both exist only because the service's `.env.development` sets `API_PAGE_ENABLED=true`; set it to `false` in your `.env` to turn them off. Why deployed services don't serve them is in [Serve a Scalar API page only when a config flag is on](../adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md), and what the page serves is in the [`service-runtime` README](../../packages/service-runtime/README.md).

## Configuration

Each service reads its settings from its own folder: a committed `.env.development` with every value it needs locally, and an optional `.env`, which git ignores, for your own overrides. Real environment variables win over both. Nothing in `.env.development` is a secret. How a service loads them is in the [Service composition root](../patterns/service-composition-root.md) pattern.

## Ports

Each service has a fixed port. This table is where ports are allocated: a new service takes the next free port in its range, and its `.env.development` links here.

| What                             | Port                     |
| -------------------------------- | ------------------------ |
| Web frontend (Vite)              | 5173                     |
| Tournament runner                | 3000                     |
| Player gateway                   | 3001                     |
| Game services                    | 3100 upwards             |
| Rock-paper-scissors game service | 3100                     |
| Agent services                   | 3200 upwards             |
| Example service                  | 3900 (temporary)         |
| Postgres                         | 5432                     |
| Grafana (otel-lgtm)              | 3300                     |
| OTLP (otel-lgtm)                 | 4317 (gRPC), 4318 (HTTP) |

If one of these is already taken on your machine, override the port in that service's `.env`. For Postgres, set it in a `.env` at the repository root, which Compose reads.

## Databases and migrations

- To write a migration, run `vp run --filter <package> db:watch` and edit that service's `migrations/current.sql`, then commit it with `vp run --filter <package> db:commit -m "<what it does>"`. The whole workflow is in the [Database migrations](../patterns/database-migration.md) pattern.
- To rebuild a service's database from its committed migrations, run `vp run --filter <package> db:reset`.
- Postgres creates the roles and databases only when its volume is empty. After a new service with a database is added, either re-run the init script against the running container, or delete the volume with `docker compose down -v` (which deletes every service's local data).
