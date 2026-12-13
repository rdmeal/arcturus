---
type: pattern
summary: Use when adding a command, query or endpoint to a service — write it as a slice in src/<area>/<slice>/, or src/<slice>/ in a service without areas, with its own route, DTO schemas, handler and SQL.
tags: [backend]
---

# Vertical slices

A slice is one command or query, end to end, in its own folder: its route, its request and response schemas, its handler and its SQL. Everything a feature needs is in one place, and where new code goes follows mechanically from what it does.

## When to use it

Whenever a service gets a new command (something that changes state) or query (something that reads it), whatever the service: the tournament runner, the player gateway, a game service or an agent service with logic worth separating from its route.

## When not to

- Background work done after a commit is a job slice. It has the same folder shape, but its own rules in [Background jobs](./background-job.md).
- `/health/live` and `/health/ready` come from `service-runtime`, not from slices (see [Service composition root](./service-composition-root.md)).
- A trivial agent that maps a decision request to an action may keep its logic inline in the route. Use a handler as soon as there is logic worth testing on its own.

## Rules

1. A service puts every slice in an area, in `src/<area>/<slice>/`, or none, in `src/<slice>/`. It takes areas when it covers more than one capability, such as the tournament runner; a service with one capability, such as a game service, is flat. Never mix the two in one service. The area is a capability, named after what the user or system does (`tournament-setup`, `match-play`), never after an entity or table (`tournaments`, `matches`). A slice that touches several tables goes in the area of the capability it serves.
2. Slice names are kebab-case verb-noun phrases: commands are imperative (`start-tournament`, `register-player`), queries start with `get-` or `list-` (`get-standings`).
3. A slice folder has a file per role: `route.ts`, `schemas.ts`, `handler.ts` and `queries.ts`. Leave out a file the slice doesn't need.
4. Exports are named after the slice in camelCase: the route's config is `<slice>RouteConfig` (`startTournamentRouteConfig`), the route factory is `<slice>Route` (`startTournamentRoute`), the handler is `<slice>` (`startTournament`), and the schemas are `<slice>Input` and `<slice>Output`.
5. The path of every endpoint is `/<area>/<slice>`, or `/<slice>` in a flat service, matching its folder. Paths never contain IDs.
6. Commands are `POST` with a JSON body, which carries any IDs. Queries are `GET` with query-string parameters. A query uses `POST` only when its input genuinely can't fit in a query string. There is no `PUT`, `PATCH` or generic update endpoint.
7. A command returns only an acknowledgement: `201` with the new ID, `202` for accepted asynchronous work, or `204`. It never returns the updated resource; clients read it through a query.
8. `route.ts` exports `<slice>RouteConfig` and `<slice>Route(deps)`, and imports `createApiApp` and `createRoute` from `@arcturus/service-runtime`, and `problemResponses` when the route declares any, never `createRoute` from `@hono/zod-openapi`, which lint forbids.
   - `<slice>RouteConfig` is made with `createRoute`: the method, the path, the request and the responses. The request is `request.query`, a zod schema, or `request.body` with `content["application/json"].schema` and `required: true`. `createRoute`'s type enforces `required: true`, because without it a request with no body skips validation and the handler gets `{}` typed as the schema.
   - `<slice>Route(deps)` returns `createApiApp().openapi(<slice>RouteConfig, handler)`. The inline handler calls the slice's handler, parses the result with `<slice>Output`, and returns it with `c.json(…, status)` (or `c.body(null, noContent)`), the status named as a constant in the file (`const created = 201;`) because lint forbids bare numbers. Parsing on the way out strips any field the schema doesn't list. The handler's return is type-checked against the declared responses, so a status or body the route doesn't declare fails `vp check`.
   - `responses` spreads `...problemResponses(...statuses)`: `400` if the route validates a request (query or body), plus each status its handler can throw (`404` for `NotFoundError`, `409` for `ConflictError`, `422` for `RuleViolationError`), never `500`. Each entry is `application/problem+json` with the schema of `ProblemDetails` and a standard description. These declarations are for the OpenAPI document; the client's error types still come from `WithProblemDetails` ([Error handling](./error-handling.md) rule 8). A failed validation of the request answers problem details through `createApiApp`'s hook ([Error handling](./error-handling.md) rule 7).
   - A slice that implements a protocol endpoint imports `<slice>RouteConfig` from the protocol package and doesn't call `createRoute` itself, so the route stays the one value both sides implement ([protocol package](./protocol-package.md)). Its `route.ts` exports only `<slice>Route(deps)`.
9. Each area has `src/<area>/router.ts`, which chains every slice in the area onto `createApiApp()` with `.route('/', <slice>Route(deps))`. `createApp` chains the areas onto `createServiceApp()` with `.route('/<area>', …)`. A flat service has no area routers: `createApp` chains each slice onto `createServiceApp()` with `.route('/', <slice>Route(deps))`. Every level starts from `createApiApp()` (`createServiceApp()` does), never a plain `new Hono()`, which lint forbids: a plain Hono sub-app silently drops its routes from the OpenAPI document ([ADR 0071](../adr/0071-generate-openapi-documents-with-hono-zod-openapi.md)). Every call is chained, never written as separate statements, or the RPC client loses the route types. The one exception is `use`, which adds no routes and whose return type is a plain Hono app without `openapi`: call it as a statement on its own, before the chain, as `createServiceApp()` does.
10. A function that returns a Hono app, such as `<slice>Route` or an area's router, leaves its return type inferred, because a Hono app's type is its routes and the RPC client reads them from it. It carries a disable comment for `typescript/explicit-module-boundary-types` with that reason, as [Linting](../develop/linting.md#the-rule-set) describes. Every other exported function, the handler included, declares its return type.
11. `schemas.ts` holds the slice's zod schemas for its request and response DTOs. DTOs are never database rows or row schemas, and never built by spreading a row: the handler maps each field explicitly.
12. The handler is a function `<slice>(deps, input)`. It is the only function in the slice that receives `deps`, and it declares only the dependencies it uses, with `Pick` on the service's `Deps` type. It never sees Hono's context.
13. `queries.ts` holds the slice's SQL as functions taking a connection (typed `CommonQueryMethods`, so they work inside a transaction or a read) and their parameters, each validating rows with a zod row schema through Slonik's `sql.type`. A statement that returns no rows uses `sql.typeAlias("void")`, and a `Date` is bound with `sql.timestamp(date)`. `sql` and the connection types come from `@arcturus/service-runtime`, never from Slonik directly. Each query aliases every column it returns to camelCase (`created_at AS "createdAt"`), so row schemas have camelCase keys. Never use a Slonik field-name interceptor. Column naming is in [Database migrations](./database-migration.md). Each slice owns its SQL, even when another slice has something similar.
    - A query that writes several rows takes them as one list of objects and writes them in a single statement. It binds the list with `sql.jsonb` and reads it back with `jsonb_to_recordset(…) as <alias> ("<camelKey>" <type>, …)`, with each record column named after the objects' camelCase keys, as [Slonik's README](https://github.com/gajus/slonik#inserting-large-number-of-rows) recommends. Never write one statement per row in a loop, and never use `sql.unnest` or `sql.join` over value tuples. A value common to every row, such as the clock's time, is bound once as its own parameter, not repeated in each object.
14. Code moves to `src/<area>/shared/` (`src/shared/` in a flat service) only when a second slice needs exactly the same thing: a query, a DTO schema for the same concept, or a pure domain function. Domain functions have no I/O and take plain values, including the current time already read from the clock.
15. New IDs are random v4 UUIDs generated in the handler with `crypto.randomUUID()`, never by a database default, so the ID is known before the insert.
16. Routes and job tasks call their handler directly. There is no mediator, command bus or handler registry.
17. Commands and queries read and write the same tables. A query may use joins or views shaped for its DTO. A dedicated read table is a local decision for one slow query, not the default.

## Exemplar

`services/example/src/messaging/` and `services/example/src/inbox/`, mounted at `/messaging` and `/inbox` by `services/example/src/app.ts`:

- `send-message` is a command: `sendMessageRouteConfig` declares a JSON body and the `201` and `400` responses, and `sendMessageRoute` answers `201` with the new ID through `sendMessage` and `insertMessage`.
- `get-message` is a query: `getMessageRouteConfig` declares a query string and the `200`, `400` and `404` responses, `getMessage` maps the row to the DTO, and `selectMessage` aliases `created_at`.
- `receive-message` (a command with a `400` response) and `list-received-messages` (a query) in `inbox` follow the same shape.
- `messagingRouter` and `inboxRouter` chain their slices onto `createApiApp()`.

Writing several rows in one statement (rule 13) is `services/tournament-runner/src/game-catalogue/list-games/queries.ts`, `upsertGameManifests`: the manifests bound as one `sql.jsonb` list, read back by `jsonb_to_recordset` with `"gameId"` matching the objects' key, and `fetchedAt` bound once.

The flat variant is `games/rock-paper-scissors/service/src/get-manifest/`, chained onto `createServiceApp()` by `games/rock-paper-scissors/service/src/app.ts`: `getManifestRoute` implements the game protocol's `getManifestRouteConfig`, so the slice has no route config of its own.

## Related

- [Structure services as vertical slices with a task-based API](../adr/0021-structure-services-as-vertical-slices.md)
- [Generate OpenAPI documents with `@hono/zod-openapi`](../adr/0071-generate-openapi-documents-with-hono-zod-openapi.md)
- [Let a service with one capability leave out areas](../adr/0067-let-a-service-with-one-capability-leave-out-areas.md)
- [Code principles](../develop/code-principles.md): rules 1 (keep it simple), 6 (keep domain logic pure), 8 (parse at the boundary) and 19 (name things in the glossary's words).
- [Background jobs](./background-job.md): job slices follow the same folder shape.
- [Database transactions](./database-transaction.md): how handlers use the database.
- [Error handling](./error-handling.md): how handlers signal expected failures.
- [Service composition root](./service-composition-root.md): where `deps` and `createApp` come from.
