---
type: ticket
status: in-progress
blocked-by: ["08"]
scopes: [arcturus]
---

# 13: A job still running at shutdown is released to retry

Part of [the spec](../spec.md); delivers the graceful shutdown of user story 1 for jobs that outlast it.

## What to build

When a service is told to shut down while a job is running, the job gets a few seconds to finish. If it's still running after that, the service hands it back to the queue before the shutdown time limit ends the process. The job then retries after its normal backoff, on the next start or in another process, instead of staying locked for hours.

## Acceptance criteria

Checked in the shared runtime's own tests, against a real worker and database:

- [ ] A job that finishes within the grace period completes, and doesn't run again.
- [ ] A job that outlasts the grace period is left queued and unlocked, with its attempt counted, and its next attempt follows the normal backoff.
- [ ] The job is released, and the database pool closed, before the shutdown time limit.
- [ ] A signal that arrives after the worker has started and before the server is listening shuts the service down the same way.
- [ ] A released job is logged once, as a warning, without its payload.
- [ ] The background-job pattern says that a job can be released while its code is still running, so its work may happen twice, which its idempotent handler must tolerate.

## Notes

- **Decision:** [Run background jobs with graphile-worker](../../../../docs/adr/0012-run-background-jobs-with-graphile-worker.md).
- **Builds on ticket 08,** which stops the worker at the same time as the server drains its requests, so jobs have most of the shutdown time limit to finish.
- **Pitfall:** releasing a job can't stop its code, which keeps running until the process exits and may still use the database pool while it closes.
- graphile-worker can fail its running jobs on request (`runner.kill()`), but logs errors as it does. How it behaves with a pool the service owns hasn't been tried.
- A process that crashes or is killed runs no shutdown code. That is the idea [A job left locked by a crashed process is recovered](../../../ideas/recover-jobs-locked-by-a-crashed-process.md).
