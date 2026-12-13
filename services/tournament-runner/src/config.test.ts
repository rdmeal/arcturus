import { ConfigError } from "@arcturus/service-runtime";
import { describe, expect, test } from "vite-plus/test";

import { loadConfig, parseConfig } from "./config.ts";
import { operatorConfigFileFactory } from "./test/factories/operator-config-file.factory.ts";
import { operatorConfigGameFactory } from "./test/factories/operator-config-game.factory.ts";
import { operatorConfigHouseAgentFactory } from "./test/factories/operator-config-house-agent.factory.ts";

const env = (overrides: Record<string, string> = {}): Record<string, string> => ({
  PORT: "3000",
  DATABASE_URL: "postgres://runner@localhost/runner",
  OPERATOR_CONFIG_PATH: "operator-config.jsonc",
  ROCK_SECRET: "whsec_rock",
  ...overrides,
});

const parseFailure = (source: Record<string, string>, text: string): ConfigError => {
  try {
    parseConfig(source, text);
  } catch (error) {
    if (error instanceof ConfigError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected parseConfig to fail");
};

describe("parseConfig", () => {
  test("resolves each house agent's player secret from its environment variable", () => {
    const houseAgent = operatorConfigHouseAgentFactory.build({
      playerSecretVariable: "ROCK_SECRET",
    });
    const text = JSON.stringify(operatorConfigFileFactory.build({ houseAgents: [houseAgent] }));

    const config = parseConfig(env({ ROCK_SECRET: "whsec_rock" }), text);

    expect(config.houseAgents).toStrictEqual([
      {
        id: houseAgent.id,
        name: houseAgent.name,
        url: houseAgent.url,
        game: houseAgent.game,
        playerSecret: "whsec_rock",
      },
    ]);
  });

  test("accepts comments and trailing commas", () => {
    const text = `{
      // The one game.
      "games": [{ "id": "rock-paper-scissors", "privateUrl": "http://rps.internal", "publicBaseUrl": "https://rps.example" },],
      "houseAgents": [],
      "resultPollIntervalSeconds": 5,
    }`;

    expect(parseConfig(env(), text).games.map(({ id }) => id)).toStrictEqual([
      "rock-paper-scissors",
    ]);
  });

  test("names the line and column of a JSONC syntax error", () => {
    const text = '{\n  "games": []\n  "houseAgents": []\n}';

    expect(parseFailure(env(), text).message).toContain("line 3, column 3");
  });

  test("names the field of an invalid value", () => {
    const text = JSON.stringify(
      operatorConfigFileFactory.build({
        houseAgents: [operatorConfigHouseAgentFactory.build({ url: "not a url" })],
      }),
    );

    expect(parseFailure(env(), text).message).toContain("houseAgents[0].url");
  });

  test("rejects a duplicate game ID", () => {
    const text = JSON.stringify(
      operatorConfigFileFactory.build({
        games: operatorConfigGameFactory.buildList(2, { id: "rock-paper-scissors" }),
      }),
    );

    expect(parseFailure(env(), text).message).toContain("games[1].id");
  });

  test("rejects a duplicate house agent ID", () => {
    const text = JSON.stringify(
      operatorConfigFileFactory.build({
        houseAgents: operatorConfigHouseAgentFactory.buildList(2, { id: "rocky" }),
      }),
    );

    expect(parseFailure(env(), text).message).toContain("houseAgents[1].id");
  });

  test("rejects a house agent whose game isn't listed", () => {
    const text = JSON.stringify(
      operatorConfigFileFactory.build({
        houseAgents: [operatorConfigHouseAgentFactory.build({ game: "poker" })],
      }),
    );

    expect(parseFailure(env(), text).message).toContain("houseAgents[0].game");
  });

  test("rejects a house agent whose player secret variable is missing", () => {
    const text = JSON.stringify(
      operatorConfigFileFactory.build({
        houseAgents: [
          operatorConfigHouseAgentFactory.build({ playerSecretVariable: "PAPER_SECRET" }),
        ],
      }),
    );

    const { message } = parseFailure(env(), text);

    expect(message).toContain("houseAgents[0].playerSecretVariable");
    expect(message).toContain("PAPER_SECRET");
  });

  test("rejects a house agent whose player secret variable is empty", () => {
    const text = JSON.stringify(
      operatorConfigFileFactory.build({
        houseAgents: [
          operatorConfigHouseAgentFactory.build({ playerSecretVariable: "ROCK_SECRET" }),
        ],
      }),
    );

    const { message } = parseFailure(env({ ROCK_SECRET: "" }), text);

    expect(message).toContain("houseAgents[0].playerSecretVariable");
  });
});

describe("loadConfig", () => {
  test("loads the committed development config", () => {
    expect(loadConfig().games.map(({ id }) => id)).toStrictEqual(["rock-paper-scissors"]);
  });
});
