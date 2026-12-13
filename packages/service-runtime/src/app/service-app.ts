import type { Database } from "../database/database.ts";
import { errorHandler } from "../errors/problem-details.ts";
import type { Worker } from "../jobs/worker.ts";
import { createApiApp } from "./api-app.ts";
import { health } from "./health.ts";
import { requestLogging } from "./request-logging.ts";

/**
 * The app every service's `createApp` starts from:
 * docs/adr/0049-build-every-services-app-from-one-runtime-factory.md. A service
 * passes its database and job worker, if it has them, so readiness checks them.
 */
// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const createServiceApp = (options: { db?: Database; worker?: Worker } = {}) => {
  const app = createApiApp();
  // Not chained: Hono's `use` returns a plain Hono type, losing `openapi`.
  app.use(requestLogging());
  return app.route("/health", health(options)).onError(errorHandler);
};
