---
type: ticket
status: ready
blocked-by: ["08"]
scopes: [arcturus]
---

# 14: A job left locked by a crashed process is recovered

Part of [the spec](../spec.md). No user story covers it: it came out of reviewing ticket 08.

## What to build

When a service's process crashes or is killed while it's running a job, the job runs again soon after the service restarts, instead of staying locked for graphile-worker's 4 hours. A job that a live process is running is never taken from it.

## Acceptance criteria

Checked in the shared runtime's own tests, against a real worker and database:

- [ ] After a process is killed while running a job, starting the service again runs the job within the time set by the decision below.
- [ ] The same holds for a job in a named queue, and for the jobs waiting behind it.
- [ ] A job running in a live process isn't unlocked when another process starts.
- [ ] The decision below is recorded in an ADR.

## Notes

- **Settle this first, with `/grill-me-with-docs`, before planning:** how a process is known to be dead. The options raised so far:
  - guarantee one live process per service, so a starting service can unlock every job. It depends on how services are deployed, which the spec leaves to batch E, and a rolling deploy breaks it, because the old and new processes overlap;
  - have workers record heartbeats, so only the jobs of workers that have gone quiet are unlocked.
- **Settle with it:** whether a service whose worker has stopped by itself should end its process. Nothing restarts the worker, so its jobs wait until the service restarts. Ending the process lets a supervisor restart it, but also stops it answering requests.
- **Pitfall:** graphile-worker's `force_unlock_workers` unlocks the jobs of the workers it's given, and must never be given a live one.
- **Decision it builds on:** [Run background jobs with graphile-worker](../../../../docs/adr/0012-run-background-jobs-with-graphile-worker.md).
