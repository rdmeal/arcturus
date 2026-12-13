import { OpenAPIHono } from "@hono/zod-openapi";

import { requestValidationError } from "../errors/validate-request.ts";

// Services import createRoute from here, so every route and its app come from one version.
export { createRoute } from "@hono/zod-openapi";

/**
 * An app whose routes are `createRoute` values registered with `app.openapi`:
 * docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md. Its
 * validation hook turns a failure into the same problem details as `validateRequest`.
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
