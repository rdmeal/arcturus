import { sql } from "slonik";
import { z } from "zod";

import type { Database } from "../database/database.ts";
import type { Worker } from "../jobs/worker.ts";
import { log } from "../observability/log.ts";
import { createApiApp, createRoute } from "./api-app.ts";

const ok = 200;
const serviceUnavailable = 503;

const liveRouteConfig = createRoute({
  method: "get",
  path: "/live",
  responses: {
    [ok]: {
      content: { "application/json": { schema: z.object({ status: z.literal("live") }) } },
      description: "The process is up.",
    },
  },
});

const readyRouteConfig = createRoute({
  method: "get",
  path: "/ready",
  responses: {
    [ok]: {
      content: { "application/json": { schema: z.object({ status: z.literal("ready") }) } },
      description: "The service's database and job worker, if it has them, are working.",
    },
    [serviceUnavailable]: {
      content: { "application/json": { schema: z.object({ status: z.literal("not-ready") }) } },
      description: "The database is unreachable or the job worker isn't running.",
    },
  },
});

const isReachable = async (db: Database): Promise<boolean> => {
  try {
    await db.read((connection) => connection.query(sql.unsafe`select 1`));
    return true;
  } catch (error) {
    log.warn({ err: error }, "the database is unreachable");
    return false;
  }
};

const isWorkerRunning = (worker: Worker): boolean => {
  const running = worker.isRunning();
  if (!running) {
    log.warn("the job worker isn't running");
  }
  return running;
};

/**
 * Mount with `.route("/health", health({ db, worker }))`. Readiness checks only
 * the service's own database and job worker, if it has them.
 */
// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const health = ({ db, worker }: { db?: Database; worker?: Worker } = {}) => {
  return createApiApp()
    .openapi(liveRouteConfig, (c) => c.json({ status: "live" as const }, ok))
    .openapi(readyRouteConfig, async (c) => {
      const ready =
        (db === undefined || (await isReachable(db))) &&
        (worker === undefined || isWorkerRunning(worker));
      if (!ready) {
        return c.json({ status: "not-ready" as const }, serviceUnavailable);
      }
      return c.json({ status: "ready" as const }, ok);
    });
};
