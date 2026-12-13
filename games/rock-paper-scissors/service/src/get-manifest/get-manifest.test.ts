import { gameManifest } from "@arcturus/game-protocol";
import { gameOptionKey } from "@arcturus/rock-paper-scissors-contract";
import { describe, expect } from "vite-plus/test";

import { test } from "../test/test.ts";

describe("GET /get-manifest", () => {
  test("the manifest parses with the game protocol's schema", async ({ client }) => {
    const response = await client["get-manifest"].$get();

    expect(response.status).toBe(200);
    expect(gameManifest.safeParse(await response.json()).error).toBeUndefined();
  });

  test("the manifest says two players, with ties possible and scores carried", async ({
    client,
  }) => {
    const response = await client["get-manifest"].$get();

    const manifest = gameManifest.parse(await response.json());
    expect(manifest.playerCounts).toStrictEqual([2]);
    expect(manifest.results).toStrictEqual({ canTie: true, hasScores: true });
  });

  test("the manifest defines rounds as an integer option from 1 to 99 with a default of 3", async ({
    client,
  }) => {
    const response = await client["get-manifest"].$get();

    const manifest = gameManifest.parse(await response.json());
    expect(manifest.options).toMatchObject([
      { key: gameOptionKey.enum.rounds, type: "integer", minimum: 1, maximum: 99, default: 3 },
    ]);
  });

  test("the manifest has no suggested match settings", async ({ client }) => {
    const response = await client["get-manifest"].$get();

    const manifest = gameManifest.parse(await response.json());
    expect(manifest.suggestedMatchSettings).toBeUndefined();
  });
});
