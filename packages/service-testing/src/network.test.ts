import { createServiceApp } from "@arcturus/service-runtime";
import { http, HttpResponse } from "msw";
import { describe, expect } from "vite-plus/test";
import { z } from "zod";

import { createServiceTest } from "./create-service-test.ts";

const greetingUrl = "http://neighbour.test/greeting";

const test = createServiceTest({
  parseConfig: () => ({}),
  testConfig: {},
  createDeps: (fixtures) => fixtures,
  createApp: () => createServiceApp(),
  handlers: [http.get(greetingUrl, () => HttpResponse.json({ greeting: "hello" }))],
});

const fetchGreeting = async (): Promise<string> => {
  const response = await fetch(greetingUrl);
  return z.object({ greeting: z.string() }).parse(await response.json()).greeting;
};

describe("network", () => {
  // With `fails`, a test passes because the `network` fixture fails the test as it ends.
  test(
    "fails a test whose outbound request no handler matches, even when the code under test catches it",
    { fails: true },
    async () => {
      const [outcome] = await Promise.allSettled([fetch("http://nowhere.test/thing")]);

      expect(outcome.status).toBe("rejected");
    },
  );

  test(
    "fails a test in which a handler throws, even when the code under test takes it as a 500",
    { fails: true },
    async ({ network }) => {
      network.use(
        http.get(greetingUrl, () => {
          throw new Error("the request didn't parse");
        }),
      );

      const response = await fetch(greetingUrl);

      expect(response.status).toBe(500);
    },
  );

  test("answers through a default handler", async () => {
    expect(await fetchGreeting()).toBe("hello");
  });

  test("a handler a test installs answers in place of the default", async ({ network }) => {
    network.use(http.get(greetingUrl, () => HttpResponse.json({ greeting: "hi" })));

    expect(await fetchGreeting()).toBe("hi");
  });

  test("a handler a test installs is gone in the next test", async () => {
    expect(await fetchGreeting()).toBe("hello");
  });
});
