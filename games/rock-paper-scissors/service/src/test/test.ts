import { createServiceTest } from "@arcturus/service-testing";

import { createApp } from "../app.ts";
import type { AppType } from "../app.ts";
import { parseConfig } from "../config.ts";

export const test = createServiceTest({
  parseConfig,
  testConfig: { PORT: "0", API_PAGE_ENABLED: "true" },
  createDeps: ({ config }) => ({ config }),
  createApp: (deps): AppType => createApp(deps),
});
