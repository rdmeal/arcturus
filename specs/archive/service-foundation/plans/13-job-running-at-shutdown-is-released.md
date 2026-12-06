---
type: plan
---

# Plan 13: A job still running at shutdown is released to retry

Implements [ticket 13](../tickets/13-job-running-at-shutdown-is-released.md), part of [the spec](../spec.md).

## Context

- **Test boundary:** the shared runtime's own tests, against a real worker and database: `packages/service-runtime/src/worker.test.ts` with `openJobDatabase`, and child-process tests in `packages/service-runtime/src/server.test.ts`.
- **ADRs:** [0012: Run background jobs with graphile-worker](../../../../docs/adr/0012-run-background-jobs-with-graphile-worker.md): workers shut down gracefully with the service, and retries and backoff come from the library, so releasing a job uses graphile-worker's own forceful shutdown (`failJobs`) rather than our own SQL.
- **Patterns:**
  - [background-job](../../../../docs/patterns/background-job.md): gains the rule on released jobs (step 5).
  - [child-process-test](../../../../docs/patterns/child-process-test.md): the signal and shutdown-timing tests (steps 1 and 4).
  - [observability](../../../../docs/patterns/observability.md): the released-job warning, with no payload (step 3).
- **What graphile-worker 0.18.0 does** (read from its `dist`, while planning, and corrected by the first test run on 2026-12-06; see Notes):
  - A worker pool's `gracefulShutdown()` waits for running jobs, with no timeout. `run()`'s `runner.stop()` calls it.
  - `runner.kill()` can't force anything once `runner.stop()` has run, because the stop deactivates the pool and `kill()` forces only an active one. So `startWorker` uses `runMigrations()` and `runTaskList()`, which return the `WorkerPool`, instead of `run()`. The pool is thenable, resolving when it finishes, so it is never awaited or returned from a promise.
  - The pool's `forcefulShutdown(message)` can follow a graceful shutdown that has begun. It unlocks each running job with `failJobs`, and returns them as `forceFailedJobs`. `failJobs` sets `locked_by` and `locked_at` to null, and `run_at = greatest(now(), run_at) + exp(least(attempts, 10))` seconds, which is the normal backoff. The attempt was already counted when the job was locked. The forceful shutdown has its own 5-second timeout.
  - The forceful path pushes "Worker … with active job … failed to stop working" into its errors, so the pool's `promise` rejects. The graceful shutdown it interrupts fails, and graphile-worker logs both at error.
  - Without batching (its default), graphile-worker records a finished or failed job without waiting, and its shutdown doesn't wait either. So `startWorker` sets `completeJobBatchDelay` and `failJobBatchDelay` to 0, whose batchers are flushed before shutdown completes.
  - A released job's code still runs. When it finishes, its worker records the outcome through a batcher that has been released, which throws, and graphile-worker logs "Failed to release job … committing seppuku" at error. That happens after `stop()` has resolved.
- **Planning decisions:**
  - **The grace period belongs to the worker:** `Worker.stop(options?: { gracePeriodMs?: number })` calls the pool's `gracefulShutdown()`, and if that hasn't settled by the end of the grace period, its `forcefulShutdown()`. `defaultJobGracePeriodMs = 5_000` is defined once, in `worker.ts`. The parameter is optional, so the test harness's worker in `service-testing`, which implements `Worker`, still type-checks unchanged.
  - **`startServer` takes `jobGracePeriodMs`** (default `defaultJobGracePeriodMs`) and passes it to `worker.stop`. It throws at once if `jobGracePeriodMs >= shutdownTimeoutMs`, so that release has time to finish. With the defaults (10 s limit, 5 s grace), release has about 5 s.
  - **Released jobs are the `forceFailedJobs` that `forcefulShutdown()` returns.** Each is logged once, at `warn`, with `jobId`, `taskName` and `attempt` and never its payload. (Planned first as tracking `runner.events`, while the pool seemed out of reach. See Notes.)
  - **Releasing is quiet otherwise.** While the worker is releasing, a flag in `worker.ts` (not matching on message text) sends graphile-worker's error lines to `debug`, and `stopAndClose` doesn't treat the pool's `promise` rejecting as a failure. Then `startServer` doesn't log "the job worker failed to stop" or set exit code 1 for a release.
  - **A released job's late failure is logged at `debug`.** Its code keeps running until the process exits, and its next query fails on the closed pool. The worker records released job IDs in a small internal module, `src/released-jobs.ts` (not exported from `index.ts`), and `createTaskList` checks it before logging a failed attempt. Step 2 first finds out what actually gets logged and thrown, and records it in Notes. If it turns out different from what's expected here, step 3 adjusts to it.
  - **Signals are handled from the moment `startServer` is called.** In `main.ts`, the only code between `await startWorker(…)` and `startServer(…)` runs synchronously, so registering the SIGTERM and SIGINT handlers at the top of `startServer`, before `listen`, covers the window from then until listening. A signal in that synchronous gap, before any listener exists, ends the process at once, as a crash would (see Notes). No new lifecycle module is needed. If a signal arrives before listening, `close()` runs, and the `startServer` promise rejects with an error that says it shut down before listening. A caller that awaits it sees the shutdown, not a hang.
  - **A new fixture, `test/fixtures/service.ts`,** runs a real worker and a real `createDatabase` pool. The existing `server.ts` fixture keeps its fake worker for the tests it already serves.

## Steps

- [x] **1. Handle shutdown signals from the moment `startServer` is called**
  - **Goal:** a SIGTERM or SIGINT that arrives after `startServer` is called but before the server is listening shuts down the same way as one that arrives after: stop the worker, run `onClose`, exit 0. Existing shutdown behaviour is unchanged, and the build stays green.
  - **Files:**
    - `packages/service-runtime/src/server.ts`: move the `process.once("SIGTERM" | "SIGINT", shutdown)` registration to the top of `startServer`, before `listen`. A shutdown before listening rejects the returned promise (`new Error("shut down before listening")`) once `close()` has finished, and `listening` is never logged. Update the JSDoc.
    - `packages/service-runtime/test/fixtures/server.ts`: a new `fails` value (rename the argument to `mode` if that reads better), `signal-before-listen`, which calls `process.kill(process.pid, "SIGTERM")` synchronously just before `startServer`. It catches the rejection and logs it at `info`, so the process can still exit 0.
    - `packages/service-runtime/src/server.test.ts`: a second helper, `runFixtureToExit(options)`, which spawns the fixture and resolves with `{ code, signal, lines }` when it exits, for a fixture that never logs `listening`. It is cleaned up with `onTestFinished` like `startFixture`.
  - **Read first:** [child-process-test](../../../../docs/patterns/child-process-test.md).
  - **Tests** (in `server.test.ts`): `shuts down the same way when a signal arrives before the server is listening`. It asserts exit code 0, and that "worker stopped" and "onClose ran" were logged. Reading those lines to prove the shutdown order is how the existing `onClose` tests already work.
  - **Check:** `vp check`, then `! vp test packages/service-runtime/src/server.test.ts`.

- [x] **2. Release jobs that outlast a grace period when the worker stops**
  - **Goal:** `worker.stop({ gracePeriodMs })` lets running jobs finish for up to `gracePeriodMs`, then hands any still running back to the queue through `runner.kill()`, with the attempt counted and the next run on the normal backoff. The pool closes afterwards, as now. The build stays green.
  - **Files:**
    - `packages/service-runtime/src/worker.ts`: `export const defaultJobGracePeriodMs = 5_000`. `Worker.stop` becomes `(options?: { gracePeriodMs?: number }) => Promise<void>`. `stopAndClose(gracePeriodMs)` races `runner.stop()` against a timer (cleared once stop settles), and on timeout calls `runner.kill()`, then still awaits `watching` and `pool.end()`. Set a `releasing` flag before `kill()`, and in `watching`, don't log "stopped unexpectedly" for a rejection while stopping (already the case), and don't let that rejection reach `stop()`'s caller. Update the JSDoc on `Worker.stop`.
    - `packages/service-runtime/src/index.ts`: export `defaultJobGracePeriodMs`.
  - **Read first:** none beyond this plan's Context.
  - **Tests** (in `worker.test.ts`, against `openJobDatabase`, with a task that waits a duration given in its payload, using a short grace period of a few hundred ms):
    - `a job that finishes within the grace period completes, and doesn't run again`: the job's row is gone from `graphile_worker.jobs`, and a counter in the task shows it ran once.
    - `a job that outlasts the grace period is left queued and unlocked, with its attempt counted`: the row has `locked_at` and `locked_by` null and `attempts = 1`, and `run_at` is about `exp(1)` seconds after the stop (assert a generous range, e.g. 2–4 s from the stop's start).
    - `stopping with a job past its grace period resolves, and closes the pool`.
  - **Explore and record:** in the outlasting test, let the task's code carry on and make a query after the stop (on `db`, the Slonik database from `openJobDatabase`, kept open), then let it throw. Capture the log (`captureLog`) and record in the Notes, dated: what graphile-worker logs during `kill()`, whether `runner.promise` rejects, what `createTaskList` logs when the released job's code fails afterwards, and whether anything is thrown outside a handler. Don't assert on log lines in this step; step 3 does.
  - **Check:** `vp check`, then `! vp test packages/service-runtime/src/worker.test.ts`.

- [x] **3. Log a released job once, as a warning, without its payload**
  - **Goal:** each job that is released is logged exactly once, at `warn`, with `jobId`, `taskName` and `attempt` and without its payload. graphile-worker's errors during the release, and the released job's own late failure, are logged only at `debug`. The build stays green.
  - **Files:**
    - `packages/service-runtime/src/released-jobs.ts` (new, internal): `markReleased(jobId: string): void` and `isReleased(jobId: string): boolean`, over a module-level `Set`.
    - `packages/service-runtime/src/worker.ts`: for each of the `forceFailedJobs` that `forcefulShutdown()` returns: `markReleased(String(job.id))` and `log.warn({ jobId, taskName, attempt }, "a job still running at shutdown was released to retry")`, with `taskName` from `job.task_identifier` and `attempt` from `job.attempts`. Each worker gets its own logger, `createWorkerLogger(hasReleased: () => boolean)`: once its worker has begun releasing, it sends graphile-worker's `error` and `warning` lines to `debug` for good, which covers the lines logged during the release and the "committing seppuku" line logged after `stop()` has resolved. `workerLogger` stays exported, as `createWorkerLogger(() => false)`, for the test harness and `jobs.test.ts`.
    - `packages/service-runtime/src/jobs.ts`: in `createTaskList`'s failure logging, a job for which `isReleased(jobId)` is true is logged at `debug` and still rethrown.
  - **Read first:** [observability](../../../../docs/patterns/observability.md).
  - **Tests** (in `worker.test.ts`, with `captureLog`):
    - `a released job is logged once, as a warning, with its job's fields and without its payload`: exactly one `warn` line carries the job's `jobId`. That line has `taskName` and `attempt`, and no payload value (put a marker string in the payload and assert it appears in no line at all).
    - `releasing a job logs nothing at error, even when the released job's code fails afterwards`: the job's code waits past the stop, then throws. The test waits until it has thrown (a promise the task resolves just before throwing, then a short sleep for graphile-worker's own line), then asserts that no line is at `error` or `fatal`, and that the one `warn` is the only line at `warn` or above.
  - **Check:** `vp check`, then `! vp test packages/service-runtime/src/worker.test.ts packages/service-runtime/src/jobs.test.ts`.

- [x] **4. `startServer` gives jobs a grace period within the shutdown limit**
  - **Goal:** on a signal, `startServer` stops the worker with `jobGracePeriodMs`, so a job that outlasts it is released and the pool closed before `shutdownTimeoutMs`. If jobs were released, the process then exits at once, 0 unless something failed, so the released code stops running. A signal before listening does the same. The build stays green.
  - **Files:**
    - `packages/service-runtime/src/worker.ts`: `Worker` gains an optional `hasReleasedJobs?: () => boolean`, true once `stop()` has released a job. It's optional, so the test harness's worker in `service-testing` is unchanged.
    - `packages/service-runtime/src/server.ts`: option `jobGracePeriodMs?: number` (default `defaultJobGracePeriodMs`). Throw at once if it isn't less than `shutdownTimeoutMs`. `stopWorker` calls `worker?.stop({ gracePeriodMs: jobGracePeriodMs })`. After a signal's `close()`, if `worker?.hasReleasedJobs?.()`, call `process.exit()`, which keeps any exit code already set. A shutdown with nothing released still exits by itself, once its output has flushed. `close()` itself never exits, because callers in-process use it. Update the JSDoc.
    - `packages/service-runtime/test/fixtures/service.ts` (new): `node service.ts <connectionString> <shutdownTimeoutMs> <jobGracePeriodMs> <mode>`, where `mode` is `normal` or `signal-before-listen`. It opens `createDatabase` and starts a real `startWorker` with one task, `testing.wait`, that waits `payload.ms`. `onClose` closes the database and logs "onClose ran". The test queues the job with `addJob` from its own `db`, before spawning, so that the fixture's worker picks it up. The task logs "job started", which the test waits for in `normal` mode before sending SIGTERM. That's reading a line for synchronisation, as the port line is.
    - `packages/service-runtime/src/server.test.ts`: tests for the new fixture, with `openJobDatabase` for the database.
  - **Read first:** [child-process-test](../../../../docs/patterns/child-process-test.md).
  - **Tests** (in `server.test.ts`, with a shutdown limit of about 3 s and a grace period of about 300 ms):
    - `releases a job that outlasts the grace period, and closes the pool, before the shutdown limit`: the job waits a minute, so it holds the event loop. Exit code 0, elapsed under the limit, "onClose ran" logged, and the job row unlocked with `attempts = 1`.
    - `a signal before the server is listening releases a running job the same way`: `signal-before-listen` mode with a long job running. In this mode the fixture awaits a promise that its task resolves when it starts, then calls `startServer` and, straight after, `process.emit("SIGTERM", "SIGTERM")`, as step 1's fixture does: it runs the listeners a real signal would, before the server is listening. The test uses step 1's `runFixtureToExit`, and asserts exit code 0, that `listening` was never logged, and that the job row is unlocked with `attempts = 1`.
    - `throws when the job grace period isn't shorter than the shutdown limit`: in-process, no child.
  - **Check:** `vp check`, then `! vp test packages/service-runtime`.

- [x] **5. Document job release**
  - **Goal:** the docs say how jobs are released at shutdown, and that a released job's work may happen twice.
  - **Files:**
    - `docs/patterns/background-job.md`: a new rule under Running. At shutdown, a job gets a grace period (`jobGracePeriodMs`, 5 s by default) and is then released to retry on its normal backoff. Releasing can't stop its code, which may still finish its work, so the work may happen twice, which its idempotent handler (rule 9) must tolerate. Add the exemplar for release: `packages/service-runtime/src/worker.ts`, `startWorker`.
    - `packages/service-runtime/README.md`: the `startServer` section (signature with `jobGracePeriodMs`, signals handled from the call, a release isn't a failure), and the `startWorker`/`Worker.stop` section (`gracePeriodMs`, the warning per released job).
    - `docs/patterns/service-composition-root.md`, rule 17: the worker stops within its grace period, with jobs still running released.
  - **Read first:** load the `writing-docs` skill. [background-job](../../../../docs/patterns/background-job.md).
  - **Tests:** none.
  - **Check:** `vp check`.

**6. Acceptance criteria**, checked at the test boundary:

- [x] A job that finishes within the grace period completes, and doesn't run again: proven by `a job that finishes within the grace period completes, and doesn't run again` in `packages/service-runtime/src/worker.test.ts`
- [x] A job that outlasts the grace period is left queued and unlocked, with its attempt counted, and its next attempt follows the normal backoff: proven by `a job that outlasts the grace period is left queued and unlocked, with its attempt counted` in `packages/service-runtime/src/worker.test.ts`
- [x] The job is released, and the database pool closed, before the shutdown time limit: proven by `releases a job that outlasts the grace period, and closes the pool, before the shutdown limit` in `packages/service-runtime/src/server.test.ts`
- [x] A signal that arrives after the worker has started and before the server is listening shuts the service down the same way: proven by `a signal before the server is listening releases a running job the same way` in `packages/service-runtime/src/server.test.ts`, and `shuts down the same way when a signal arrives before the server is listening` in `packages/service-runtime/src/server.test.ts`
- [x] A released job is logged once, as a warning, without its payload: proven by `a released job is logged once, as a warning, with its job's fields and without its payload` and `releasing a job logs nothing at error, even when the released job's code fails afterwards` in `packages/service-runtime/src/worker.test.ts`
- [x] The background-job pattern says that a job can be released while its code is still running, so its work may happen twice, which its idempotent handler must tolerate: proven by rule 17 in `docs/patterns/background-job.md` (step 5)

## Notes

- 2026-12-06: The first run of steps 1 and 2's tests failed, for three reasons the planning session couldn't see. Fixed in new commits, with the plan changed as agreed with the developer:
  - **A job that finished in time stayed locked.** graphile-worker records a finished job without waiting (`completeJob(job)` isn't awaited, in `dist/worker.js`), and with batching off, which is its default, its shutdown doesn't wait for it. So `pool.end()` cut it off. That was so before this ticket, at every shutdown. `startWorker` now sets `completeJobBatchDelay` and `failJobBatchDelay` to 0, and shutdown flushes those batchers.
  - **`runner.kill()` can't force a shutdown after `runner.stop()`.** `stop()` deactivates the pool, and `kill()` forces only an active one. `startWorker` now uses `runMigrations()` and `runTaskList()` in place of `run()`, and calls the `WorkerPool`'s `gracefulShutdown()` and then `forcefulShutdown()`. Step 3 now uses the `forceFailedJobs` it returns, in place of tracking `runner.events`. Nothing used `run()`'s cron support. The pool is thenable, so it must never be awaited or returned from a promise.
  - **A signal with no listener ends the process at once.** Node doesn't queue it for a later turn of the event loop, so step 1's fixture killed itself. The fixture now calls `startServer`, then `process.emit("SIGTERM", "SIGTERM")`, which runs the listeners before the server is listening. Step 4's test does the same. A real signal in the synchronous gap between `await startWorker(…)` and `startServer(…)` still ends the process, like a crash, which is the idea [A job left locked by a crashed process is recovered](../../../ideas/recover-jobs-locked-by-a-crashed-process.md). The developer chose this over a signal handler installed by `startWorker`.
  - The planned exploration of what a released job logs and throws was read from graphile-worker's `dist` instead, once `run()` was dropped: see Context.
- 2026-12-06: With `runTaskList`, a worker pool with no tasks fails each of its workers ("No runnable tasks!"), logs each at error, then shuts itself down. `run()` put up with an empty list. The runtime's tests that started a worker with `taskList: {}` now use an idle task. Every real service has tasks.
- 2026-12-06: Follow-up: an empty task list should fail the type check, and a service with no tasks should start no worker (ticket) → [ticket 14](../tickets/14-a-worker-cant-start-without-tasks.md)
- 2026-12-06: A released job's code holds the event loop, through whatever it awaits, so after `onClose` the process would sit until `shutdownTimeoutMs` and exit 1. The developer chose that `startServer` exits at once after a shutdown that released jobs, as graphile-worker advises, so the released code stops sooner. Step 4 changed to match: `Worker` gains an optional `hasReleasedJobs`.
- 2026-12-06: Follow-up: when ticket 09 adds telemetry, its flush must finish inside `onClose`, or before it, because a shutdown that released jobs calls `process.exit()` straight after `onClose` (ticket 09) → [ticket 09](../tickets/09-a-messages-trace-shows-in-grafana.md)
- 2026-12-06: Step 4's tests are in a new file, `packages/service-runtime/src/job-release.test.ts`, with its own `startFixture` for `test/fixtures/service.ts`, not in `server.test.ts`. With them added, `server.test.ts` went past oxlint's default `max-lines` (300), and child-process-test rule 5 keeps a fixture's helper in its test file. The two files repeat about 30 lines of stdout reading. The developer chose this split for now.
- 2026-12-06: Follow-up: decide whether to keep `max-lines` for test files, and if so how tests split across files (idea) → [ADR 0056](../../../../docs/adr/0056-lint-strictly-relaxing-tests-only-where-a-rule-doesnt-fit.md)
- 2026-12-06: After ADR 0056, the job release tests are back in `server.test.ts`, with one `startFixture` for both fixtures.
- 2026-12-06: After review R1.1: a signal before listening makes `startServer` resolve to nothing, not reject. A service's `main.ts` rethrows what it doesn't expect, so the rejection ended the real service with exit 1. The fixtures no longer catch, as `main.ts` doesn't.
- 2026-12-06: After review R1.3: a job released on its last attempt is logged at error, not as released to retry, because graphile-worker never takes it again.
- 2026-12-06: After review R1.4: released jobs are keyed on the worker pool that held the lock (`locked_by`) as well as the job ID, because job IDs start from 1 in every database.
- 2026-12-06: After review R1.5: `Worker.hasReleasedJobs` is required, not optional as step 4 planned. The test harness's `createTestWorker` and the fakes in the runtime's tests return `() => false`.
