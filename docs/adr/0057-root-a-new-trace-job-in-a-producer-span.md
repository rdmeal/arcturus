---
type: adr
status: accepted
date: 2026-12-06
summary: addJob with newTrace starts a short `create <task name>` producer span, the root of the new trace and linked to its cause, and every attempt of the job is its child, so retries are siblings in one trace instead of a trace each.
tags: [backend, observability]
---

# Root a new-trace job in a producer span

## Context

[Trace each decision through jobs as its own trace](./0043-trace-each-decision-through-jobs-as-its-own-trace.md) has `addJob` store the active trace context in a job's reserved `_trace` payload key. Each attempt of the job runs in a `CONSUMER` span, `process <task name>`, that continues the stored context, so a job's retries are sibling spans in one trace. For a new unit of work, such as a match's start or a decision request, `addJob(…, { newTrace: true })` starts a new trace linked to its cause instead. That ADR doesn't say which span is the new trace's root.

The obvious candidate is the first attempt's consumer span. But every attempt starts from whatever `_trace` holds when it runs. If nothing in `_trace` names a parent, each attempt is a root span of its own, so each retry of a new-trace job would be a separate trace. That loses what ADR 0043 promises: that one trace shows a decision end to end, retries included.

A job that continues its trace has no such problem. The span that queued it is already the parent of every attempt.

## Decision

We will root a new-trace job's trace in a producer span:

- **`addJob(…, { newTrace: true })` starts a `PRODUCER` span named `create <task name>`,** after OpenTelemetry's messaging convention for creating a message. It's a root span, in a new trace, with a span link to the span that was active when the job was queued.
- **It ends at once,** and its context is what `addJob` writes to `_trace`. So every attempt's `process <task name>` span is its child, and retries are siblings in the new trace.
- **A job that continues its trace gets no producer span.** Its attempts are children of the span that queued it.

## Consequences

- One trace shows a new unit of work end to end, retries included, as it does for any other job.
- The new trace starts with a span that lasts no time, and its start time is when the job was queued, not when it first ran. The gap shows how long the job waited.
- The producer span is ended before the job is inserted, because its context is part of the payload the insert writes. So if the insert fails, or the transaction rolls back afterwards, Tempo still shows a one-span trace for a job that was never queued. That costs nothing but a stray trace.
- The link from the producer span is the way from the new trace back to its cause. A backend that doesn't show span links shows the two traces as unrelated, except through context fields such as `matchId`.
- The producer span's context is stored in the job's payload. Changing how the root is chosen later affects only jobs queued after the change, so for a time the two shapes coexist in a backend.
- The code is in `packages/service-runtime/src/jobs/job-trace.ts`, `newTraceCause`.

## Alternatives considered

- **The first attempt's consumer span as the root, linked to the cause:** one span fewer, but each retry becomes a trace of its own, because no attempt can be the parent of another.
- **A producer span for every job:** consistent, but it adds a span to every job and gains nothing for one that continues its trace, whose queuing span is already the parent.
