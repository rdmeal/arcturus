import type { AddressInfo } from "node:net";

import { serve } from "@hono/node-server";
import { onTestFinished } from "vite-plus/test";

/** Serves `app` on a free port for the rest of the test, and returns its base URL. */
export const serveApp = async (app: {
  fetch: (request: Request) => Response | Promise<Response>;
}): Promise<string> => {
  const listening = Promise.withResolvers<AddressInfo>();
  const server = serve({ fetch: app.fetch, port: 0 }, (info) => {
    listening.resolve(info);
  });
  onTestFinished(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  );
  const { port } = await listening.promise;
  return `http://localhost:${String(port)}`;
};
