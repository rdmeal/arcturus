---
type: ticket
status: in-progress
blocked-by: []
scopes: [arcturus]
---

# 01: Group service-runtime's source by capability

## What to build

Every source file and test of the shared service runtime sits flat in one folder, so it's hard to see what goes together. Group them into folders by capability, without changing any behaviour or what the package exports. Services import only through the package's exports, so none of them changes.

The agreed layout, where each folder holds those files and the tests of them:

```
src/
  index.ts  server.ts  settings.ts  clock.ts
  app/            service-app, request-logging, health
  errors/         domain-error, problem-details, validate-request
  database/       database, sql
  jobs/           jobs, job-trace, released-jobs, worker
  observability/  context, log, serialize-error, spans
  telemetry/      telemetry (the --import entry point), instrumentations, metric-readers, telemetry-shutdown
```

- **The root** keeps the public barrel, the server's start-up and shutdown (which ties the app, the worker and the telemetry flush together), settings parsing and the clock.
- **`errors/`** holds what the error handling pattern covers: the domain error categories, their mapping to problem details, and request validation's 400.
- **`observability/` and `telemetry/` are separate.** The first is what service code calls (the logger, `annotate`, `withSpan`). The second is the OpenTelemetry SDK's start-up and shutdown.
- **Tests** move with their subjects. The tracing test goes with observability, the job tracing test with jobs and the service app test with the app. The shared test helpers stay where they are, outside `src/`.
- **Files are moved, never renamed,** even where a name repeats its folder's.
- **The package has one barrel,** its root `index.ts`. Folders get no barrel of their own, and files import each other by direct path.

Three other changes go in the same PR:

- **The test harness's `db` fixture file is renamed to `db-fixture`.** Its old name was the same as the test database package it imports. The public `TestDatabase` type keeps its name.
- **The codebase guide gets a short "Inside a package" paragraph.** It says three things:
  - A package's public API is only what its `package.json` exports name.
  - Once a package's `src/` has more than a handful of files, they're grouped in folders by capability.
  - There are no barrel files inside a package, because they invite import cycles and hide where a symbol is defined.
- **The service runtime's README groups its exports under the same headings as the folders.** Only the headings and order change, not the wording.

## Acceptance criteria

Checked by the existing tests and `vp check`, since no behaviour changes:

- [ ] The service runtime's source and tests are in the layout above, with every file keeping its name, and no folder has a barrel file.
- [ ] The package's exports are exactly what they were. Its main entry point exports the same names, and the `--import` telemetry entry point still starts OpenTelemetry for a service, as shown by the example service's `dev` and `start` scripts working unchanged.
- [ ] Every test in the service runtime, the test harness, the test database package and the example service passes, with no test changed except for its import paths.
- [ ] `vp check` passes.
- [ ] The test harness's `db` fixture lives in a file named `db-fixture`, and `TestDatabase` is still exported under that name.
- [ ] Every doc, lint setting and idea that names a moved or renamed file points at its new path: the patterns' exemplar lists, the child process test pattern, the lint configuration and the idea about OpenTelemetry's module hooks.
- [ ] The codebase guide has the "Inside a package" paragraph, and the service runtime's README groups its exports by the same capabilities as the folders.

## Notes

- [Keep the tests' Postgres in its own package](../../../../docs/adr/0050-keep-the-tests-postgres-in-its-own-package.md) is why the test harness and the test database package stay separate.
- [Start OpenTelemetry from service-runtime with Node's --import](../../../../docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md) names the telemetry entry point by its package export. The export's name stays; only the file it points to moves.
- The telemetry entry point must not import anything that loads a module an instrumentation patches, such as pino. Moving it mustn't add such an import.
- Load the `writing-docs` skill before editing the codebase guide, the README or the patterns.
