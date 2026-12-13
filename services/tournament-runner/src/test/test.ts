import { createServiceTest } from "@arcturus/service-testing";

import { createApp } from "../app.ts";
import type { AppType } from "../app.ts";
import { gameServiceHandlers } from "../clients/game-service/game-service.handlers.ts";
import { createGameServiceClient } from "../clients/game-service/game-service.ts";
import { parseConfig } from "../config.ts";
import { createManifestCache } from "../game-catalogue/list-games/manifest-cache.ts";

const testOperatorConfig = JSON.stringify({
  games: ["alpha", "beta", "gamma"].map((id) => ({
    id,
    privateUrl: `http://${id}.test`,
    publicBaseUrl: `https://${id}.example`,
  })),
  houseAgents: [],
  resultPollIntervalSeconds: 1,
});

export const test = createServiceTest({
  parseConfig: (env) => parseConfig(env, testOperatorConfig),
  // The `db` fixture is the test's database, so DATABASE_URL is never used.
  testConfig: {
    PORT: "0",
    DATABASE_URL: "postgres://unused@localhost/unused",
    OPERATOR_CONFIG_PATH: "test-operator-config.jsonc",
    API_PAGE_ENABLED: "true",
  },
  database: "tournament_runner",
  createDeps: ({ config, db, clock }) => ({
    config,
    db,
    clock,
    gameService: createGameServiceClient(),
    manifestCache: createManifestCache(),
  }),
  createApp: (deps): AppType => createApp(deps),
  handlers: gameServiceHandlers,
});
