import type { Database } from "../database/database.ts";
import { errorHandler } from "../errors/problem-details.ts";
import type { Worker } from "../jobs/worker.ts";
import { createApiApp } from "./api-app.ts";
import { serveApiPage } from "./api-page.ts";
import { health } from "./health.ts";
import { requestLogging } from "./request-logging.ts";

interface ServiceAppOptions {
  db?: Database;
  worker?: Worker;
  apiPage?: { enabled: boolean; title: string };
}

/**
 * The app every service's `createApp` starts from:
 * docs/adr/0049-build-every-services-app-from-one-runtime-factory.md. A service
 * passes its database and job worker, if it has them, so readiness checks them,
 * and `apiPage` from its config to serve its OpenAPI document and API page.
 */
// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const createServiceApp = (options: ServiceAppOptions = {}) => {
  const { apiPage } = options;
  const app = createApiApp();
  // Not chained: Hono's `use` returns a plain Hono type, losing `openapi`.
  app.use(requestLogging());
  if (apiPage?.enabled === true) {
    // Not chained either, so its routes, which may not exist, stay out of the RPC client's types.
    serveApiPage(app, apiPage);
  }
  return app.route("/health", health(options)).onError(errorHandler);
};
