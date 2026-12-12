---
type: adr
status: accepted
date: 2026-12-12
summary: System tests start every backend service from its real start command as a child process, against one Testcontainers Postgres, and drive them only through their HTTP APIs, from tests/system with their own command and CI job, while "E2E test" is kept for Playwright through the browser, so the services are proven together, and the risks of running TypeScript source checked, long before the frontend exists.
tags: [testing]
---

# Test the services together with system tests run as child processes

## Context

Each service is tested mostly through its own API, in process, with its neighbours faked by MSW ([Test services mostly through their API, in-process](./0032-test-services-through-their-api.md)). Nothing in those tests shows that the tournament runner, the player gateway, a game service and its agents work together. [Test protocol contracts with shared schemas and end-to-end tests](./0073-test-protocol-contracts-with-shared-schemas-and-e2e-tests.md) leaves behaviour across calls to "end-to-end tests of the main cases, running the real services together", such as an unknown match polled, or a forfeit on timeout. Every case it lists is about the services' APIs, not the web frontend.

Browser tests with Playwright are planned with the web frontend, after the walking skeleton. Most people mean a browser test when they say "end-to-end", so the same word for both kinds of test would be ambiguous in planning and conversation.

The walking skeleton also has risks that only running services can check: Node stripping the types of workspace packages behind pnpm symlinks ([Run TypeScript source directly, with no build step](./0018-run-typescript-source-directly.md)), `--import` of service-runtime's telemetry entry point ([Start OpenTelemetry from service-runtime with Node's --import](./0041-start-opentelemetry-from-service-runtime-with-import.md)), and background jobs calling other services.

## Decision

We will test the backend services together with **system tests**, and keep the name **E2E test** for tests that drive the web frontend in a browser with Playwright.

- A system test starts every backend service from its real start command, each as a child process on a free port, as the [child process test](../patterns/child-process-test.md) pattern does for one process. The services share one Postgres container from Testcontainers ([Run test databases in Testcontainers](./0034-run-test-databases-in-testcontainers.md)), with a database each, migrated before they start. The test waits for each service to be ready.
- It drives the services only through their HTTP APIs. It never touches a database or imports service code, only the protocol packages' schemas and route values.
- System tests live in their own workspace package, `tests/system`, run with their own command (`vp run test:system`) rather than `vp test`, and have their own CI job behind the quality gate ([Gate pull requests on one quality-gate job after parallel checks](./0045-gate-pull-requests-on-one-quality-gate-job.md)).
- The end-to-end tests that ADR 0073 calls for are system tests.

## Consequences

- The services are proven to work together from the walking skeleton on, without the web frontend or any Docker image of a service, which fits [Run infrastructure in Compose and services on the host](./0030-run-infrastructure-in-compose-and-services-on-the-host.md).
- The real start commands run, so type stripping through workspace symlinks, the telemetry entry point and jobs across processes are checked by every run.
- Starting every service is slow, so the stack starts once per run and each test works only on data it created. System tests cover the main cases; detailed behaviour stays in each service's API tests.
- A player or game service that misbehaves on purpose has to be a real server started by the test, because MSW can't intercept calls between other processes.
- `vp test` stays fast and doesn't include them, so a contributor runs `vp run test:system` before a pull request that changes how services talk.
- How a system test is written is the [System tests](../patterns/system-test.md) pattern.

## Alternatives considered

- **Every service in the test's process, built with its `createApp`:** faster, but OpenTelemetry and the logger are global to a process, the services would share module state, and none of the risks of running the real start commands would be checked.
- **Docker Compose with service images:** contradicts running services on the host, and needs the production images that come with packaging and release.
- **No cross-service tests until the browser tests exist:** nothing would prove the services work together until the frontend is built.
