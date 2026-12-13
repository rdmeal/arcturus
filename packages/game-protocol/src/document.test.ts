import { readFile } from "node:fs/promises";

import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { documentFile } from "./document-file.ts";
import { gameProtocolDocument } from "./document.ts";
import { gameProtocolRoutes } from "./routes.ts";

const publishedKey = z.object({
  components: z.object({
    schemas: z.object({
      BooleanOptionDefinition: z.object({
        properties: z.object({ key: z.object({ pattern: z.string() }) }),
      }),
    }),
  }),
});

describe("gameProtocolDocument", () => {
  test("the committed OpenAPI document is what the package generates", async () => {
    const committed: unknown = JSON.parse(await readFile(documentFile, "utf8"));

    // A JSON round trip drops what JSON can't hold, as writing the file did.
    expect(
      committed,
      "openapi.json is stale: run `vp run --filter @arcturus/game-protocol generate`",
    ).toStrictEqual(JSON.parse(JSON.stringify(gameProtocolDocument())));
  });

  test("the document lists every route of the protocol", () => {
    const { paths } = z
      .object({ paths: z.record(z.string(), z.unknown()) })
      .parse(gameProtocolDocument());

    expect(Object.keys(paths).toSorted()).toStrictEqual(
      gameProtocolRoutes.map((route) => route.path).toSorted(),
    );
  });

  test("the published option-key pattern accepts a camelCase key and rejects __proto__", () => {
    const { components } = publishedKey.parse(gameProtocolDocument());
    const pattern = new RegExp(
      components.schemas.BooleanOptionDefinition.properties.key.pattern,
      "u",
    );

    expect(pattern.test("rounds")).toBe(true);
    expect(pattern.test("__proto__")).toBe(false);
  });
});
