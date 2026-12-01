import { problemResponse } from "@arcturus/service-testing";
import { describe, expect } from "vite-plus/test";

import { mockReceiveMessage } from "../../clients/inbox/inbox.handlers.ts";
import { sendMessage } from "../../test/arrange.ts";
// oxlint-disable-next-line no-restricted-imports -- a repeated job can't be produced through the API
import { queueDeliverMessage } from "../../test/direct-db.ts";
import { test } from "../../test/test.ts";

describe("messaging.deliver-message", () => {
  test("delivers a sent message to the inbox once", async ({ client, network, runJobs }) => {
    const inbox = mockReceiveMessage(network);
    const id = await sendMessage(client, { body: "Hello" });

    await runJobs();

    expect(inbox.requests).toStrictEqual([{ messageId: id, body: "Hello" }]);
    const response = await client.messaging["get-message"].$get({ query: { id } });
    expect(await response.json()).toMatchObject({ deliveredAt: "2030-01-01T00:00:00.000Z" });
  });

  test("a repeated delivery job for a delivered message sends nothing", async ({
    client,
    db,
    network,
    runJobs,
  }) => {
    const id = await sendMessage(client);
    await runJobs();
    const inbox = mockReceiveMessage(network);
    await queueDeliverMessage(db, { messageId: id });

    await runJobs();

    expect(inbox.requests).toStrictEqual([]);
  });

  test.for([409, 422])(
    "a delivery rejected with %i completes without retrying",
    async (status, { client, network, runJobs }) => {
      const inbox = mockReceiveMessage(network, () => problemResponse(status));
      const id = await sendMessage(client);

      await runJobs();
      await runJobs({ includeDelayed: true });

      expect(inbox.requests).toHaveLength(1);
      const response = await client.messaging["get-message"].$get({ query: { id } });
      expect(await response.json()).toMatchObject({ deliveredAt: null });
    },
  );

  test.for([429, 503])(
    "a delivery that fails with %i is retried and then delivered",
    async (status, { client, network, runJobs }) => {
      mockReceiveMessage(network, () => problemResponse(status));
      const id = await sendMessage(client, { body: "Hello" });
      await runJobs({ allowFailures: true });
      const failed = await client.messaging["get-message"].$get({ query: { id } });
      expect(await failed.json()).toMatchObject({ deliveredAt: null });
      const inbox = mockReceiveMessage(network);

      await runJobs({ includeDelayed: true });

      expect(inbox.requests).toStrictEqual([{ messageId: id, body: "Hello" }]);
      const delivered = await client.messaging["get-message"].$get({ query: { id } });
      expect(await delivered.json()).toMatchObject({ deliveredAt: "2030-01-01T00:00:00.000Z" });
    },
  );
});
