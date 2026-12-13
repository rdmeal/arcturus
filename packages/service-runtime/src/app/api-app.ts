import { createRoute as createLibraryRoute, OpenAPIHono } from "@hono/zod-openapi";
import type { RouteConfig } from "@hono/zod-openapi";

import { requestValidationError } from "../errors/request-validation-error.ts";

/**
 * A route for `app.openapi`, as the library's `createRoute` makes it, except
 * that a request body must be `required: true`: without it, a request with no
 * body skips validation and the handler gets `{}` typed as the schema.
 */
export const createRoute = <
  P extends string,
  R extends Omit<RouteConfig, "path"> & {
    path: P;
    request?: { body?: { required: true } };
  },
>(
  config: R,
): ReturnType<typeof createLibraryRoute<P, R>> => createLibraryRoute(config);

/**
 * An app whose routes are `createRoute` values registered with `app.openapi`:
 * docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md. Its
 * validation hook answers a failure with 400 problem details (error-handling rule 7).
 */
// oxlint-disable-next-line typescript/explicit-module-boundary-types -- a Hono app's type is its routes, inferred so the RPC client follows them
export const createApiApp = () =>
  new OpenAPIHono({
    defaultHook: (result) => {
      if (!result.success) {
        throw requestValidationError(result.error);
      }
    },
  });
