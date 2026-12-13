// Type-checked by `vp check`, never run: the `@ts-expect-error` fails the check
// if createRoute stops requiring `required: true` on a request body.
import { z } from "zod";

import { createRoute } from "./api-app.ts";

const ok = 200;
const thing = z.object({ name: z.string() });
const responses = { [ok]: { description: "Done." } };

export const requiredBody = createRoute({
  method: "post",
  path: "/things",
  request: { body: { content: { "application/json": { schema: thing } }, required: true } },
  responses,
});

export const noBody = createRoute({ method: "get", path: "/things", responses });

export const optionalBody = createRoute({
  method: "post",
  path: "/things",
  // @ts-expect-error -- without `required: true`, a request with no body skips validation
  request: { body: { content: { "application/json": { schema: thing } } } },
  responses,
});
