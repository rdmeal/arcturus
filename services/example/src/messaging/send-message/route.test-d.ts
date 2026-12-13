// Type-checked by `vp check`, never run: each `@ts-expect-error` fails the
// check if the route stops rejecting a response it doesn't declare
// (docs/adr/0071-generate-openapi-documents-with-hono-zod-openapi.md).
import { createApiApp } from "@arcturus/service-runtime";

import { sendMessageRouteConfig } from "./route.ts";

const ok = 200;
const created = 201;
const id = "0b6f7e4e-3c1a-4d2b-9f5e-8a7c6d5e4f3a";

export const declaredResponse = createApiApp().openapi(sendMessageRouteConfig, (c) =>
  c.json({ id }, created),
);

export const undeclaredStatus = createApiApp().openapi(
  sendMessageRouteConfig,
  // @ts-expect-error -- the route declares 201, not 200
  (c) => c.json({ id }, ok),
);

export const undeclaredBody = createApiApp().openapi(
  sendMessageRouteConfig,
  // @ts-expect-error -- the route's 201 body has a string `id`
  (c) => c.json({ id: 1 }, created),
);
