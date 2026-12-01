import { cloneDatabase } from "@arcturus/test-database";
import { Logger, runMigrations } from "graphile-worker";
import { onTestFinished } from "vite-plus/test";

import { createDatabase, openWorkerPool } from "../src/index.ts";
import type { Database } from "../src/index.ts";

const quietLogger = new Logger(() => () => {
  // graphile-worker's own lines would only clutter the test output.
});

/** An empty database of the test's own, with graphile-worker's schema. */
export const openJobDatabase = async (): Promise<{ db: Database; connectionString: string }> => {
  const { connectionString } = await cloneDatabase({ prefix: "jobs", onCleanup: onTestFinished });
  const pool = openWorkerPool(connectionString);
  await runMigrations({ pgPool: pool, logger: quietLogger });
  await pool.end();
  const { db, close } = await createDatabase({ connectionString });
  onTestFinished(close);
  return { db, connectionString };
};
