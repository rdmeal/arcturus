// Loaded with `node --import`, before any application code, so instrumentations
// can patch modules as they load: docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md
// Nothing imported here may load a module an instrumentation patches, such as pino.
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { join } from "node:path";

import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from "@opentelemetry/semantic-conventions";
import { z } from "zod";

import { instrumentations } from "./instrumentations.ts";
import { metricReaders } from "./metric-readers.ts";

// Patches ES modules as they load, as `require` hooks do for CommonJS.
// oxlint-disable-next-line typescript/no-deprecated -- OpenTelemetry's hook is the only one it supports, and it needs `register`, not `registerHooks`
register("@opentelemetry/instrumentation/hook.mjs", import.meta.url);

// A service's `dev` and `start` scripts run from its own folder.
const { name, version } = z
  .object({ name: z.string(), version: z.string().optional() })
  .parse(JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")));

const sdk = new NodeSDK({
  resource: resourceFromAttributes({
    [ATTR_SERVICE_NAME]: name,
    ...(version === undefined ? {} : { [ATTR_SERVICE_VERSION]: version }),
  }),
  instrumentations: instrumentations(),
  ...metricReaders(process.env),
});
sdk.start();

// Imported only now, because it loads the logger, and so pino, which must be
// patched first.
const { onTelemetryShutdown } = await import("./telemetry-shutdown.ts");
onTelemetryShutdown(() => sdk.shutdown());
