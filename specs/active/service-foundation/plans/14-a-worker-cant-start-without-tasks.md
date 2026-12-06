---
type: plan
---

# Plan 14: A worker can't be started without tasks

Implements [ticket 14](../tickets/14-a-worker-cant-start-without-tasks.md), part of [the spec](../spec.md).

## Context

- **Test boundary:** the type checker (`vp check`), and the shared runtime's own tests, which must still pass unchanged. There are no new tests: see the planning decisions.
- **ADRs:**
  - [0012: Run background jobs with graphile-worker](../../../../docs/adr/0012-run-background-jobs-with-graphile-worker.md): the worker and its task list are graphile-worker's. The branded `TaskList` must stay assignable to graphile-worker's own `TaskList`, because `startWorker`, the test harness's `runQueuedJobs` and `jobs.test.ts`'s `runQueuedJobs` hand it to graphile-worker.
  - [0018: Run TypeScript source directly, with no build step](../../../../docs/adr/0018-run-typescript-source-directly.md): the brand must be erasable, for example a `declare const taskListBrand: unique symbol` in an intersection type, with no runtime value.
- **Patterns:**
  - [background-job](../../../../docs/patterns/background-job.md): rule 4 changes (step 3).
  - [service-composition-root](../../../../docs/patterns/service-composition-root.md): gains the rule on a service with a database but no tasks, next to rule 19 (step 3).
- **Planning decisions:**
  - **No type-level tests.** The types prevent the misuse, and the developer chose not to add `expectTypeOf` or `@ts-expect-error` tests to guard them against being loosened later. Instead, a comment next to each type says why it is non-empty or branded, so that nobody loosens it without knowing what it prevents. The acceptance criteria are shown once, by hand, in step 4.
  - **The exported name stays `TaskList`.** It becomes the branded type, defined in `jobs.ts`, in place of the re-export of graphile-worker's `TaskList`. So callers, the test harness included, don't change. `worker.ts` imports it from `./jobs.ts`.
  - **`tasks.ts` keeps its tuple type with `as const`**, rather than `satisfies`, because it's the shortest.
  - **Rejected, as in the ticket:** a runtime check in `startWorker`, and a lint rule.

## Steps

- [x] **1. `createTaskList` requires at least one task**
  - **Goal:** an empty list of tasks passed to `createTaskList` fails the type check. Every existing call still type-checks, and the build stays green.
  - **Files:**
    - `packages/service-runtime/src/jobs.ts`: `createTaskList`'s `tasks` becomes `readonly [TaskDefinition<NoInfer<TDeps>, never>, ...TaskDefinition<NoInfer<TDeps>, never>[]]`. A named type is fine if it reads better. Add a comment saying why it's non-empty: graphile-worker's worker pool fails each worker with no tasks ("No runnable tasks!") and then shuts itself down, so the service would be unready for good, with nothing saying why.
    - `services/example/src/tasks.ts`: `tasks` becomes `[deliverMessageTask] as const`, so it keeps its tuple type.
    - `packages/service-runtime/src/jobs.test.ts`: the test "throws when two tasks have the same name" builds `tasks` as an array. Make it `as const`, or inline the list.
    - The other callers pass inline literals such as `[task]`, which are inferred as tuples, so they should need no change. If one doesn't type-check, fix it the same way.
  - **Read first:** [Comments](../../../../.claude/rules/typescript.md#comments) (loaded automatically when a `.ts` file is touched).
  - **Tests:** none new. The existing tests must still type-check.
  - **Check:** `vp check --no-fmt`

- [x] **2. `startWorker` requires a task list built by `createTaskList`**
  - **Goal:** `startWorker` given a task list not built by `createTaskList`, such as `{}`, fails the type check. Every existing call still type-checks, and the build stays green.
  - **Files:**
    - `packages/service-runtime/src/jobs.ts`: replace `export type { TaskList } from "graphile-worker"` with an exported branded type, for example `export type TaskList = GraphileTaskList & { readonly [taskListBrand]: true }`, where `declare const taskListBrand: unique symbol` and `GraphileTaskList` is graphile-worker's `TaskList` imported under another name. Add a comment saying why it's branded: only `createTaskList` makes one, so a hand-written list, empty or not, can't reach `startWorker`. `createTaskList` returns `TaskList`, built as graphile-worker's type and asserted to the brand once, at its `return`.
    - `packages/service-runtime/src/worker.ts`: import `TaskList` from `./jobs.ts` in place of graphile-worker. `startWorker`'s `taskList` is that type. It's passed to `runTaskList` unchanged.
    - `packages/service-runtime/src/index.ts`: still exports `type TaskList` from `./jobs.ts`. Check that it now resolves to the branded type.
    - The test harness (`packages/service-testing/src/jobs.ts`, `create-service-test.ts`) and `jobs.test.ts`'s own `runQueuedJobs`, which takes graphile-worker's `TaskList`, should need no change, because the branded type is assignable to graphile-worker's.
  - **Read first:** [Comments](../../../../.claude/rules/typescript.md#comments). If the type assertion is linted, see [Disable comments](../../../../docs/develop/linting.md#disable-comments).
  - **Tests:** none new.
  - **Check:** `vp check --no-fmt`, then hand the developer `! vp test packages/service-runtime packages/service-testing services/example` to run.

- [x] **3. The patterns say how to handle a service with no tasks**
  - **Goal:** the patterns say what a service with a database but no tasks does, and that the task list is built only with `createTaskList`.
  - **Files:**
    - `docs/patterns/service-composition-root.md`: a new rule next to rule 19. A service with a database but no tasks has no `tasks.ts`, starts no worker, and passes none to `createServiceApp` or `startServer`, so its readiness checks only its database. Renumber the rules after it if it's inserted, and update any links to those rule numbers (grep `service-composition-root.md` for `rule`).
    - `docs/patterns/background-job.md` rule 4: the task list is built with `createTaskList`, from at least one task. `tasks` is a tuple (`as const`), because `createTaskList` takes only a non-empty list and `startWorker` only a task list it built. That's why a service with no tasks starts no worker (link the new composition-root rule).
  - **Read first:** the `writing-docs` skill. [background-job](../../../../docs/patterns/background-job.md) and [service-composition-root](../../../../docs/patterns/service-composition-root.md), in full.
  - **Tests:** none.
  - **Check:** `vp fmt docs/patterns` and `vp check --no-fmt`

**4. Acceptance criteria**, checked by the type checker and in the shared runtime's own tests. For the first two, write the call temporarily (for example at the end of `packages/service-runtime/src/jobs.ts`), run `vp check --no-fmt`, confirm the type error, delete the call, and record the error in Notes:

- [x] `createTaskList` with an empty list of tasks doesn't type-check: shown by `createTaskList([], {})` failing `vp check`, recorded in Notes.
- [x] `startWorker` with a task list not built by `createTaskList`, such as `{}`, doesn't type-check: shown by `startWorker({ connectionString: "", taskList: {} })` failing `vp check`, recorded in Notes.
- [x] The example service's task registry and `main.ts`, and the test harness's use of `createTaskList`, still type-check and work unchanged in behaviour: proven by `vp check --no-fmt` and the existing tests passing (`! vp test packages/service-runtime packages/service-testing services/example`, run by the developer).
- [x] The composition root pattern says that a service with a database but no tasks starts no worker and passes none to `createServiceApp` or `startServer`, so its readiness checks only its database. The background-job pattern's rule 4 says the task list must be built with `createTaskList`, from at least one task: proven by step 3's edits to `docs/patterns/service-composition-root.md` and `docs/patterns/background-job.md`.

## Notes

- 2026-12-06: Step 2 touched two things the plan missed. `packages/service-testing/src/run-jobs.test.ts`'s "fails when the worker can't fetch jobs" test handed `runQueuedJobs` a hand-written task list, which the brand now rejects. It builds one with `createTaskList` and an idle task instead, with the same behaviour. And `createTaskList`'s `as TaskList` fails `typescript/no-unsafe-type-assertion`, so it has a disable comment: the brand is given there and nowhere else.
- 2026-12-06: Step 3 inserted the no-tasks rule as service-composition-root rule 20, so the telemetry rule is now 21, and rule 3's link to it changed to match. Nothing outside the pattern linked those rule numbers, apart from finished plans, which were left as written.
- 2026-12-06: Acceptance criteria 1 and 2, shown by a temporary `packages/service-runtime/src/ac-probe.ts`, since deleted. `vp check --no-fmt` rejected `createTaskList([], {})` with "TS2345: Argument of type '[]' is not assignable to parameter of type 'Tasks<{}>'", and `startWorker({ connectionString: "", taskList: {} })` with "TS2322: Type '{}' is not assignable to type 'TaskList'".
