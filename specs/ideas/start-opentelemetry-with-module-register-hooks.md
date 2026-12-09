---
type: idea
summary: Load OpenTelemetry's ESM hook through `module.registerHooks()` instead of the deprecated `module.register()`, so services start without a deprecation warning and keep working when Node removes `register`.
scopes: [arcturus]
raised-in: service-foundation 09
---

# Telemetry starts with Node's synchronous module hooks

## The problem

The telemetry entry point, `packages/service-runtime/src/telemetry/telemetry.ts`, registers `@opentelemetry/instrumentation/hook.mjs` with `module.register()`, so that ES modules such as `pg` and pino are patched as they load. Node 26 deprecates `register` in favour of `module.registerHooks()`, so every service prints `DEP0205` when it starts, and the code carries a lint disable comment for `typescript/no-deprecated`. Once Node removes `register`, ESM instrumentation stops without any error: queries and log records would silently drop out of traces.

## What we know

- OpenTelemetry documents `@opentelemetry/instrumentation/hook.mjs` as the only supported hook, and it is written for `module.register()`, as an off-thread loader.
- import-in-the-middle 3.7, which that hook wraps, already ships `register-hooks.mjs` and `create-hook.mjs` for the synchronous hooks. Using it directly would make `import-in-the-middle` a direct dependency, which needs ADR 0020's checks, and would rely on a path OpenTelemetry doesn't support.
- OpenTelemetry tracks the move in [opentelemetry-js#4933](https://github.com/open-telemetry/opentelemetry-js/issues/4933).
- [Start OpenTelemetry from service-runtime with Node's --import](../../docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md) sets the `--import` entry point, but not which hook it uses: that choice is in the planning decisions of service-foundation's plan 09.
- Only the manual check in Grafana proves the hook works, since the runtime's tests run without `--import`.

## What needs settling

- Whether to wait for OpenTelemetry to support `registerHooks`, or move earlier onto import-in-the-middle's own hook.
- Which Node version removes `register`, which sets how long waiting is safe.
