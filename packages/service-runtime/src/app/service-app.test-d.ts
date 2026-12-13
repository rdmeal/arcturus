// Type-checked by `vp check`, never run: every service's app must stay an
// OpenAPIHono in its type, so routes can be registered and documented on it.
import { expectTypeOf } from "vite-plus/test";

import { createServiceApp } from "./service-app.ts";

type ServiceApp = ReturnType<typeof createServiceApp>;

expectTypeOf<ServiceApp>().toHaveProperty("openapi");
expectTypeOf<ServiceApp>().toHaveProperty("getOpenAPI31Document");
