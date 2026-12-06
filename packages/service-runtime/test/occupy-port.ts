import { once } from "node:events";
import { createServer } from "node:http";

import { onTestFinished } from "vite-plus/test";
import { z } from "zod";

const address = z.object({ port: z.number() });

/** Listens on a free port for the rest of the test, and returns it, so a server started on it can't listen. */
export const occupyPort = async (): Promise<number> => {
  const other = createServer();
  other.listen(0);
  await once(other, "listening");
  onTestFinished(() => {
    other.close();
  });
  return address.parse(other.address()).port;
};
