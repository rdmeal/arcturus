// Type-checked by `vp check`, never run: every service's app must stay an
// OpenAPIHono in its type, so routes can be registered and documented on it.
import type { ExtractSchema } from "hono/types";
import { expectTypeOf } from "vite-plus/test";

import { createServiceApp } from "./service-app.ts";

type ServiceApp = ReturnType<typeof createServiceApp>;

expectTypeOf<ServiceApp>().toHaveProperty("openapi");
expectTypeOf<ServiceApp>().toHaveProperty("getOpenAPI31Document");

// The API page's routes may not exist, so the RPC client must never see them:
// the app's type has only the health endpoints, whatever the options.
expectTypeOf<keyof ExtractSchema<ServiceApp>>().toEqualTypeOf<"/health/live" | "/health/ready">();
