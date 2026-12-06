import type { JobHelpers, TaskList as GraphileTaskList } from "graphile-worker";
import type { DatabaseTransactionConnection } from "slonik";
import { z } from "zod";

import { annotate, withContextFields } from "./context.ts";
import { DomainError } from "./domain-error.ts";
import { log } from "./log.ts";
import { isReleased } from "./released-jobs.ts";
import { sql } from "./sql.ts";

declare const taskListBrand: unique symbol;

/**
 * graphile-worker's task list, as only `createTaskList` makes it, so a
 * hand-written list, such as an empty `{}`, can't reach `startWorker`.
 */
export type TaskList = GraphileTaskList & { readonly [taskListBrand]: true };

/**
 * A background job's task, made by `defineTask`. Its name is stored with every
 * job queued under it, so it never changes once a job has been queued.
 */
export interface TaskDefinition<TDeps, TPayload> {
  readonly name: string;
  /** Throws unless `payload` matches the task's schema. */
  readonly check: (payload: TPayload) => void;
  /** Parses a stored payload and runs the handler with it. */
  readonly run: (deps: TDeps, payload: unknown) => Promise<void>;
}

/**
 * The payload key `addJob` stores trace context in, so no payload schema may
 * define it (docs/adr/0043-trace-each-decision-through-jobs-as-its-own-trace.md).
 */
const traceKey = "_trace";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const withoutTraceKey = (payload: unknown): unknown => {
  if (!isRecord(payload) || !Object.hasOwn(payload, traceKey)) {
    return payload;
  }
  const { [traceKey]: _trace, ...rest } = payload;
  return rest;
};

/**
 * `never` for a payload type that names the reserved key, so its schema can't
 * be passed. An index signature, as `z.object({})` has, doesn't name it.
 */
type WithoutTraceKey<TPayload> = string extends keyof TPayload
  ? unknown
  : typeof traceKey extends keyof TPayload
    ? never
    : unknown;

export const defineTask = <TDeps, TSchema extends z.ZodType>(
  name: string,
  payloadSchema: TSchema & WithoutTraceKey<z.output<TSchema>>,
  handler: (deps: TDeps, payload: z.output<TSchema>) => Promise<void>,
): TaskDefinition<TDeps, z.input<TSchema>> => {
  if (payloadSchema instanceof z.ZodObject && Object.hasOwn(payloadSchema.shape, traceKey)) {
    throw new Error(`A payload schema can't define "${traceKey}"`);
  }
  return Object.freeze({
    name,
    check: (payload: z.input<TSchema>) => {
      payloadSchema.parse(payload);
    },
    run: (deps: TDeps, payload: unknown) =>
      handler(deps, payloadSchema.parse(withoutTraceKey(payload))),
  });
};

/**
 * Queues a job on the transaction's connection, so it commits or rolls back
 * with the data it belongs to (docs/adr/0012-run-background-jobs-with-graphile-worker.md).
 */
export const addJob = async <TPayload>(
  connection: DatabaseTransactionConnection,
  task: TaskDefinition<never, TPayload>,
  payload: NoInfer<TPayload>,
): Promise<void> => {
  task.check(payload);
  await connection.query(sql.typeAlias("void")`
    select from graphile_worker.add_job(${task.name}, ${JSON.stringify(payload)}::json)
  `);
};

interface JobRun<TDeps> {
  readonly task: TaskDefinition<TDeps, never>;
  readonly deps: TDeps;
  readonly payload: unknown;
  readonly helpers: JobHelpers;
}

const runJob = <TDeps>({ task, deps, payload, helpers: { job } }: JobRun<TDeps>): Promise<void> =>
  withContextFields(async () => {
    annotate({ jobId: job.id, taskName: job.task_identifier, attempt: job.attempts });
    try {
      await task.run(deps, payload);
    } catch (error) {
      // Released at shutdown, so the worker has already logged it, and the
      // failure of the code carrying on no longer counts as the job's attempt.
      if (isReleased(job)) {
        log.debug({ err: error }, "a released job failed after its release");
        throw error;
      }
      // A domain error means the input can never succeed, so retrying is pointless.
      if (error instanceof DomainError) {
        log.warn({ err: error, code: error.code }, "job ended with a domain error");
        return;
      }
      if (job.attempts >= job.max_attempts) {
        log.error({ err: error }, "job failed on its last attempt");
      } else {
        log.warn({ err: error }, "job attempt failed");
      }
      throw error;
    }
  });

/**
 * At least one task, because graphile-worker's worker pool fails each of its
 * workers when it has no tasks, then shuts itself down, so the service would
 * stay unready for good with nothing saying why. A service with no tasks
 * starts no worker (docs/patterns/service-composition-root.md).
 */
type Tasks<TDeps> = readonly [TaskDefinition<TDeps, never>, ...TaskDefinition<TDeps, never>[]];

/**
 * graphile-worker's task list for `tasks`, each running its handler with `deps`.
 * Throws if two tasks share a name, because one would silently replace the other.
 */
export const createTaskList = <TDeps>(tasks: Tasks<NoInfer<TDeps>>, deps: TDeps): TaskList => {
  const taskList: GraphileTaskList = {};
  for (const task of tasks) {
    if (Object.hasOwn(taskList, task.name)) {
      throw new Error(`Two tasks are named "${task.name}"`);
    }
    taskList[task.name] = (payload: unknown, helpers: JobHelpers) =>
      runJob({ task, deps, payload, helpers });
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the brand is given here and nowhere else
  return taskList as TaskList;
};
