---
type: ticket
status: in-progress
blocked-by: ["13"]
scopes: [arcturus]
---

# 14: A worker can't be started without tasks

Part of [the spec](../spec.md). It delivers no user story: it was raised while ticket 13 was implemented, which moved `startWorker` onto graphile-worker's `runTaskList` (see [plan 13's Notes](../plans/13-job-running-at-shutdown-is-released.md#notes)).

## What to build

A worker pool with no tasks fails each of its workers ("No runnable tasks!"), logs each at error, then shuts itself down. `startWorker` then logs "the job worker stopped unexpectedly", and `/health/ready` answers 503 for good, with nothing saying why. A new service with a database but no jobs yet, written from the example's `main.ts`, would hit this.

Make it impossible to write instead. `createTaskList` accepts only a non-empty list of tasks, and returns a task list that `startWorker` requires. So an empty task registry, or a hand-written task list such as `{}`, fails the type check before anything runs. The composition root pattern says what a service with no jobs does instead: it starts no worker.

## Acceptance criteria

Checked by the type checker and in the shared runtime's own tests:

- [ ] `createTaskList` with an empty list of tasks doesn't type-check.
- [ ] `startWorker` with a task list not built by `createTaskList`, such as `{}`, doesn't type-check.
- [ ] The example service's task registry and `main.ts`, and the test harness's use of `createTaskList`, still type-check and work unchanged in behaviour.
- [ ] The composition root pattern says that a service with a database but no tasks starts no worker and passes none to `createServiceApp` or `startServer`, so its readiness checks only its database. The background-job pattern's rule 4 says the task list must be built with `createTaskList`, from at least one task.

## Notes

- **The type:** a non-empty tuple, `readonly [TaskDefinition, ...TaskDefinition[]]`, for `createTaskList`'s `tasks`, and a branded result type for `startWorker`'s `taskList`. A service's `tasks.ts` then keeps its tuple type, with `as const` or `satisfies`. Settle the details when planning.
- **Proving a type error:** a type-level test with a described `@ts-expect-error`, or vitest's `expectTypeOf`, in `packages/service-runtime/src/jobs.test.ts` or `worker.test.ts`. Choose when planning, checking the lint rules for `@ts-expect-error` (see [Linting](../../../../docs/develop/linting.md)).
- `jobs.test.ts` hands graphile-worker raw task lists through `runTaskListOnce`, not `startWorker`, so it may need no change. The runtime's tests that start a worker already use a task (ticket 13).
- **Rejected:** a runtime check in `startWorker` (the type check catches it earlier, and the developer chose not to add it as well), and a lint rule (whether a list is empty is a type question, not a syntax one).
