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
- **What graphile-worker 0.18.0 does** (read from its `dist`, while planning):
  - `runner.stop()` is a graceful shutdown: it waits for running jobs, with no timeout.
  - `runner.kill()` calls `stop()`, sleeps 500 ms, then calls the worker pool's `forcefulShutdown`. That unlocks each running job with `failJobs`: `locked_by` and `locked_at` are set to null, and `run_at = greatest(now(), run_at) + exp(least(attempts, 10))` seconds, which is the normal backoff. The attempt was already counted when the job was locked. The forceful shutdown has its own 5-second timeout.
  - The forceful path pushes "Worker … with active job … failed to stop working" into its errors, so `runner.promise` rejects, and graphile-worker logs at error.
  - `forcefulShutdown` returns `forceFailedJobs`, but `run()` doesn't expose the worker pool, so the runner can't see them. `runner.events` (`job:start`, `job:complete`, …) is public.
- **Planning decisions:**
  - **The grace period belongs to the worker:** `Worker.stop(options?: { gracePeriodMs?: number })` calls `runner.stop()`, and if that hasn't settled by the end of the grace period, it calls `runner.kill()`. `defaultJobGracePeriodMs = 5_000` is defined once, in `worker.ts`. The parameter is optional, so the test harness's worker in `service-testing`, which implements `Worker`, still type-checks unchanged.
  - **`startServer` takes `jobGracePeriodMs`** (default `defaultJobGracePeriodMs`) and passes it to `worker.stop`. It throws at once if `jobGracePeriodMs >= shutdownTimeoutMs`, so that release has time to finish. With the defaults (10 s limit, 5 s grace, 0.5 s in `kill()`), release has about 4.5 s.
  - **Released jobs are found through `runner.events`:** the worker tracks running jobs from `job:start` until `job:complete`. Once `kill()` has finished, each job still tracked was released and is logged once, at `warn`, with `jobId`, `taskName` and `attempt` and never its payload. Reaching into the worker pool for `forceFailedJobs` was rejected because it isn't a public API.
  - **Releasing is quiet otherwise.** While the worker is releasing, a flag in `worker.ts` (not matching on message text) sends graphile-worker's error lines to `debug`, and `stopAndClose` doesn't treat `runner.promise` rejecting as a failure. Then `startServer` doesn't log "the job worker failed to stop" or set exit code 1 for a release.
  - **A released job's late failure is logged at `debug`.** Its code keeps running until the process exits, and its next query fails on the closed pool. The worker records released job IDs in a small internal module, `src/released-jobs.ts` (not exported from `index.ts`), and `createTaskList` checks it before logging a failed attempt. Step 2 first finds out what actually gets logged and thrown, and records it in Notes. If it turns out different from what's expected here, step 3 adjusts to it.
  - **Signals are handled from the moment `startServer` is called.** In `main.ts`, the only code between `await startWorker(…)` and `startServer(…)` runs synchronously, so registering the SIGTERM and SIGINT handlers at the top of `startServer`, before `listen`, covers the whole window. No new lifecycle module is needed. If a signal arrives before listening, `close()` runs, and the `startServer` promise rejects with an error that says it shut down before listening. A caller that awaits it sees the shutdown, not a hang.
  - **A new fixture, `test/fixtures/service.ts`,** runs a real worker and a real `createDatabase` pool. The existing `server.ts` fixture keeps its fake worker for the tests it already serves.

## Steps

- [ ] **1. Handle shutdown signals from the moment `startServer` is called**
  - **Goal:** a SIGTERM or SIGINT that arrives after `startServer` is called but before the server is listening shuts down the same way as one that arrives after: stop the worker, run `onClose`, exit 0. Existing shutdown behaviour is unchanged, and the build stays green.
  - **Files:**
    - `packages/service-runtime/src/server.ts`: move the `process.once("SIGTERM" | "SIGINT", shutdown)` registration to the top of `startServer`, before `listen`. A shutdown before listening rejects the returned promise (`new Error("shut down before listening")`) once `close()` has finished, and `listening` is never logged. Update the JSDoc.
    - `packages/service-runtime/test/fixtures/server.ts`: a new `fails` value (rename the argument to `mode` if that reads better), `signal-before-listen`, which calls `process.kill(process.pid, "SIGTERM")` synchronously just before `startServer`. It catches the rejection and logs it at `info`, so the process can still exit 0.
    - `packages/service-runtime/src/server.test.ts`: a second helper, `runFixtureToExit(options)`, which spawns the fixture and resolves with `{ code, signal, lines }` when it exits, for a fixture that never logs `listening`. It is cleaned up with `onTestFinished` like `startFixture`.
  - **Read first:** [child-process-test](../../../../docs/patterns/child-process-test.md).
  - **Tests** (in `server.test.ts`): `shuts down the same way when a signal arrives before the server is listening`. It asserts exit code 0, and that "worker stopped" and "onClose ran" were logged. Reading those lines to prove the shutdown order is how the existing `onClose` tests already work.
  - **Check:** `vp check`, then `! vp test packages/service-runtime/src/server.test.ts`.

- [ ] **2. Release jobs that outlast a grace period when the worker stops**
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

- [ ] **3. Log a released job once, as a warning, without its payload**
  - **Goal:** each job that is released is logged exactly once, at `warn`, with `jobId`, `taskName` and `attempt` and without its payload. graphile-worker's errors during the release, and the released job's own late failure, are logged only at `debug`. The build stays green.
  - **Files:**
    - `packages/service-runtime/src/released-jobs.ts` (new, internal): `markReleased(jobId: string): void` and `isReleased(jobId: string): boolean`, over a module-level `Set`.
    - `packages/service-runtime/src/worker.ts`: track running jobs from `runner.events` (`job:start` adds `{ id, taskName, attempt }`, `job:complete` removes it). After `kill()`, for each job still tracked: `markReleased(id)` and `log.warn({ jobId, taskName, attempt }, "a job still running at shutdown was released to retry")`. While `releasing`, `workerLogger` sends `error` and `warning` lines to `debug`. The logger is module-level, so the flag has to reach it, for example through a module-level set of releasing runners or a logger built per worker. Choose the simpler one when implementing.
    - `packages/service-runtime/src/jobs.ts`: in `createTaskList`'s failure logging, a job for which `isReleased(jobId)` is true is logged at `debug` and still rethrown.
    - Adjust these to what step 2 recorded in Notes, if that differs.
  - **Read first:** [observability](../../../../docs/patterns/observability.md).
  - **Tests** (in `worker.test.ts`, with `captureLog`):
    - `a released job is logged once, as a warning, with its job's fields and without its payload`: exactly one `warn` line carries the job's `jobId`. That line has `taskName` and `attempt`, and no payload value (put a marker string in the payload and assert it appears in no line at all).
    - `releasing a job logs nothing at error, even when the released job's code fails afterwards`: no line at `error` or `fatal`, and only the one `warn`.
  - **Check:** `vp check`, then `! vp test packages/service-runtime/src/worker.test.ts packages/service-runtime/src/jobs.test.ts`.

- [ ] **4. `startServer` gives jobs a grace period within the shutdown limit**
  - **Goal:** on a signal, `startServer` stops the worker with `jobGracePeriodMs`, so a job that outlasts it is released and the pool closed before `shutdownTimeoutMs`, and the process exits 0. A signal before listening does the same. The build stays green.
  - **Files:**
    - `packages/service-runtime/src/server.ts`: option `jobGracePeriodMs?: number` (default `defaultJobGracePeriodMs`). Throw at once if it isn't less than `shutdownTimeoutMs`. `stopWorker` calls `worker?.stop({ gracePeriodMs: jobGracePeriodMs })`. Update the JSDoc.
    - `packages/service-runtime/test/fixtures/service.ts` (new): `node service.ts <connectionString> <shutdownTimeoutMs> <jobGracePeriodMs> <mode>`, where `mode` is `normal` or `signal-before-listen`. It opens `createDatabase` and starts a real `startWorker` with one task, `test.sleep`, that waits `payload.ms`. `onClose` closes the database and logs "onClose ran". The test queues the job with `addJob` from its own `db`, before spawning, so that the fixture's worker picks it up. To know the job has started, the fixture logs a line from inside the task ("job started"), which the test waits for. That's reading a line for synchronisation, as the port line is.
    - `packages/service-runtime/src/server.test.ts`: tests for the new fixture, with `openJobDatabase` for the database.
  - **Read first:** [child-process-test](../../../../docs/patterns/child-process-test.md).
  - **Tests** (in `server.test.ts`, with a shutdown limit of about 3 s and a grace period of about 300 ms):
    - `releases a job that outlasts the grace period, and closes the pool, before the shutdown limit`: exit code 0, elapsed well under the limit, "onClose ran" logged, and the job row unlocked with `attempts = 1`.
    - `a signal before the server is listening releases a running job the same way`: `signal-before-listen` mode with a long job running. In this mode the fixture awaits a promise that its task resolves when it starts. Then, in one synchronous run, it calls `process.kill(process.pid, "SIGTERM")` and `startServer`. Node delivers the signal on a later turn of the event loop, by which time `startServer` has registered its handlers. Any `await` between the two would leave Node's default handler to kill the process. The test asserts exit code 0 and the job row unlocked.
    - `throws when the job grace period isn't shorter than the shutdown limit`: in-process, no child.
  - **Check:** `vp check`, then `! vp test packages/service-runtime`.

- [ ] **5. Document job release**
  - **Goal:** the docs say how jobs are released at shutdown, and that a released job's work may happen twice.
  - **Files:**
    - `docs/patterns/background-job.md`: a new rule under Running. At shutdown, a job gets a grace period (`jobGracePeriodMs`, 5 s by default) and is then released to retry on its normal backoff. Releasing can't stop its code, which may still finish its work, so the work may happen twice, which its idempotent handler (rule 9) must tolerate. Add the exemplar for release: `packages/service-runtime/src/worker.ts`, `startWorker`.
    - `packages/service-runtime/README.md`: the `startServer` section (signature with `jobGracePeriodMs`, signals handled from the call, a release isn't a failure), and the `startWorker`/`Worker.stop` section (`gracePeriodMs`, the warning per released job).
    - `docs/patterns/service-composition-root.md`, rule 17: the worker stops within its grace period, with jobs still running released.
  - **Read first:** load the `writing-docs` skill. [background-job](../../../../docs/patterns/background-job.md).
  - **Tests:** none.
  - **Check:** `vp check`.

**6. Acceptance criteria**, checked at the test boundary:

- [ ] A job that finishes within the grace period completes, and doesn't run again: proven by `a job that finishes within the grace period completes, and doesn't run again` in `packages/service-runtime/src/worker.test.ts`
- [ ] A job that outlasts the grace period is left queued and unlocked, with its attempt counted, and its next attempt follows the normal backoff: proven by `a job that outlasts the grace period is left queued and unlocked, with its attempt counted` in `packages/service-runtime/src/worker.test.ts`
- [ ] The job is released, and the database pool closed, before the shutdown time limit: proven by `releases a job that outlasts the grace period, and closes the pool, before the shutdown limit` in `packages/service-runtime/src/server.test.ts`
- [ ] A signal that arrives after the worker has started and before the server is listening shuts the service down the same way: proven by `a signal before the server is listening releases a running job the same way` and `shuts down the same way when a signal arrives before the server is listening` in `packages/service-runtime/src/server.test.ts`
- [ ] A released job is logged once, as a warning, without its payload: proven by `a released job is logged once, as a warning, with its job's fields and without its payload` and `releasing a job logs nothing at error, even when the released job's code fails afterwards` in `packages/service-runtime/src/worker.test.ts`
- [ ] The background-job pattern says that a job can be released while its code is still running, so its work may happen twice, which its idempotent handler must tolerate: proven by the new rule in `docs/patterns/background-job.md` (step 5)

## Notes
