import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { Scalar } from "@scalar/hono-api-reference";

import type { createApiApp } from "./api-app.ts";

const documentPath = "/openapi.json";
const pagePath = "/docs";
const bundlePath = "/docs/scalar.js";
const ok = 200;

// The package's exports don't include its browser bundle, so it's found next to the main entry.
const bundleFile = fileURLToPath(
  new URL("browser/standalone.js", import.meta.resolve("@scalar/api-reference")),
);

let bundle: Promise<string> | undefined;

const loadBundle = async (): Promise<string> => {
  try {
    return await readFile(bundleFile, "utf8");
  } catch (error) {
    // Forgotten, so one failed read doesn't fail every later request.
    bundle = undefined;
    throw error;
  }
};

const readBundle = (): Promise<string> => {
  bundle ??= loadBundle();
  return bundle;
};

/**
 * Registers the OpenAPI document, the Scalar page and its bundle on `app`,
 * served from the installed package rather than a CDN:
 * docs/adr/0072-serve-a-scalar-api-page-behind-a-config-flag.md. The document
 * is generated on each request, so it lists routes added to `app` later.
 */
export const serveApiPage = (
  app: ReturnType<typeof createApiApp>,
  { title }: { title: string },
): void => {
  app.doc31(documentPath, { openapi: "3.1.0", info: { title, version: "unversioned" } });
  app.get(
    pagePath,
    Scalar({
      url: documentPath,
      cdn: bundlePath,
      pageTitle: title,
      // Each calls Scalar's servers from the developer's browser; the agent, on by default on
      // localhost, uploads the whole document.
      telemetry: false,
      showDeveloperTools: "never",
      agent: { disabled: true },
    }),
  );
  app.get(bundlePath, async (c) =>
    c.body(await readBundle(), ok, { "content-type": "text/javascript; charset=utf-8" }),
  );
};
