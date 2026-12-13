---
type: pattern
summary: Use when behaviour spans several backend services (a tournament played through the tournament runner, the player gateway, a game service and its players) — write a system test in tests/system that drives the real services, started once per run as child processes, only through their HTTP APIs.
tags: [backend, testing]
---

# System tests

A system test runs every backend service as a real process and checks, through their HTTP APIs, that they work together: a tournament created on the tournament runner is played by a game service and its players through the player gateway, and ends with standings. It covers what no single service's tests can see, such as a decision request travelling from a game to a player and back, or a match error pausing a tournament.

## When to use it

- The main cases of behaviour across services, such as a tournament completing, a player forfeiting after a timeout, or a game service rejecting a match.
- Behaviour across calls of a protocol, which shared schemas can't fix ([Test protocol contracts with shared schemas and end-to-end tests](../adr/0073-test-protocol-contracts-with-shared-schemas-and-e2e-tests.md)).

## When not to

- For one service's behaviour, however detailed. Test it in-process through its API (see [Service API tests](./service-api-test.md)), with its neighbours faked.
- For one process's lifecycle, such as signal handling or exit codes. Use a [child-process test](./child-process-test.md).
- For anything seen through the web frontend. That is an E2E test, with Playwright in a browser.

## Rules

1. System tests live in the `tests/system` package, and run with `vp run test:system`, never with `vp test`.
2. Name each test file after the behaviour it covers, in `tests/system/src/` (`round-robin.test.ts`). Shared helpers, such as starting the stack, stub players and polling, live in `tests/system/src/support/`, imported by direct path, with no barrel.
3. Cover only the main cases. A rule with many variants is tested in the service that owns it; a system test shows that the services agree on it once.
4. Drive the services only through their public HTTP APIs. Never read or write a service's database, and never import a service's code. Build requests and parse responses with the protocol packages' schemas and route values.
5. The stack starts once per run, in Vitest's `globalSetup`, and stops when the run ends. Each test creates its own tournament, and its own players where it needs them, and asserts only on those, so tests can't see each other's data and can run in any order.
6. Start every service from its real start command, as a child process run with `process.execPath`, as [Child-process tests](./child-process-test.md) rule 3 does, never through a shell or `vp`. Before starting anything, reserve a free port for each service, then pass each service its own port and the other services' URLs as environment variables, because the services call each other in a cycle and every URL must be known up front.
7. Every service uses one Postgres container from Testcontainers, with a database each, migrated before the services start. The setup waits until each service's `/health/ready` answers before any test runs, and fails the run, naming the service, if one exits or never becomes ready.
8. The stack has its own operator config, committed in `tests/system`, with short match settings (such as a 2-second decision deadline and a short result poll interval), so a case that waits for a timeout stays fast.
9. Each service's stdout and stderr go to a log file per service in `tests/system/logs/`, which is git-ignored and emptied at the start of every run, never to the test output. When a service exits early, the setup prints the path of its log.
10. Wait for an outcome by polling the API with a helper that retries until a condition holds or a timeout passes, and fails with the last response it saw. Never wait with a fixed sleep.
11. A player that misbehaves on purpose is a stub player: a real HTTP server that the test starts on `127.0.0.1`, port `0`, registers through the tournament runner's API and stops with `onTestFinished`. The stack's gateway allows `127.0.0.1` through its private-host allowlist. MSW can't intercept calls between other processes.
12. A game service that misbehaves on purpose is the stack's one stub game, listed in its operator config and started with the stack. Its manifest has a `behaviour` game option (such as `reject-start`, `lose-match` or `never-finish`), which each test sets when it creates its tournament.
13. Assert on what a client of the runner sees: tournament statuses, matches, results, standings and decision logs. Don't assert on service logs or timings.

## Exemplar

None yet: established by the first ticket that uses it.

## Related

- [Test the services together with system tests run as child processes](../adr/0080-test-the-services-together-with-system-tests.md): why system tests exist, and why they run real processes.
- [Test protocol contracts with shared schemas and end-to-end tests](../adr/0073-test-protocol-contracts-with-shared-schemas-and-e2e-tests.md): the end-to-end tests it calls for are system tests.
- [Run test databases in Testcontainers](../adr/0034-run-test-databases-in-testcontainers.md)
- [Code principles](../develop/code-principles.md): rule 30 (test behaviour, not implementation) and rule 31 (one behaviour per test).
- [Child-process tests](./child-process-test.md): how a process is spawned and killed.
- [Service API tests](./service-api-test.md): where detailed behaviour is tested.
