---
type: idea
summary: Run a job again soon after its service restarts when the process running it crashed or was killed, instead of leaving it locked for graphile-worker's 4 hours.
scopes: [arcturus]
raised-in: service-foundation 08
---

# A job left locked by a crashed process is recovered

## The problem

When a service's process crashes or is killed while it's running a job, it runs no shutdown code, so the job stays locked. graphile-worker treats a lock as expired only after 4 hours, so the job, and any jobs queued behind it in a named queue, wait that long before they run again. A job that a live process is running must never be taken from it.

Graceful shutdown is covered separately, by [ticket 13](../archive/service-foundation/tickets/13-job-running-at-shutdown-is-released.md).

## What we know

- **Builds on** [Run background jobs with graphile-worker](../../docs/adr/0012-run-background-jobs-with-graphile-worker.md).
- **Guarantee one live process per service,** so a starting service can unlock every job. It depends on how services are deployed, which the service-foundation spec leaves to batch E, and a rolling deploy breaks it, because the old and new processes overlap.
- **Have workers record heartbeats,** so only the jobs of workers that have gone quiet are unlocked.
- **Pitfall:** graphile-worker's `force_unlock_workers` unlocks the jobs of the workers it's given, and must never be given a live one.
- **Testing:** once settled, it can be checked in the shared runtime's own tests, against a real worker and database: a killed process's job runs again within the agreed time, including in a named queue, and a live process's job is never unlocked.

## What needs settling

- How a process is known to be dead, and so how soon its jobs run again.
- Whether a service whose worker has stopped by itself should end its process. Nothing restarts the worker, so its jobs wait until the service restarts. Ending the process lets a supervisor restart it, but also stops it answering requests.
- Whether the decision needs an ADR. It probably does.
