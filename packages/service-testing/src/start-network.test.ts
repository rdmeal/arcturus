import { http, HttpResponse } from "msw";
import { describe, expect, onTestFinished, test } from "vite-plus/test";

import { startNetwork } from "./network.ts";

const open = () => {
  const started = startNetwork([
    http.get("http://neighbour.test/throws", () => {
      throw new Error("the body didn't parse");
    }),
    http.get("http://neighbour.test/fails", () => HttpResponse.error()),
  ]);
  onTestFinished(() => {
    started.network.close();
  });
  return started;
};

const messages = (problems: readonly Error[]) => problems.map(({ message }) => message);

describe("startNetwork", () => {
  test("rejects and records a request that no handler matches", async () => {
    const { takeProblems } = open();

    await expect(fetch("http://nowhere.test/thing")).rejects.toThrow(TypeError);

    expect(messages(takeProblems())).toStrictEqual([
      "No handler matches GET http://nowhere.test/thing",
    ]);
  });

  test("records a handler that throws", async () => {
    const { takeProblems } = open();

    const response = await fetch("http://neighbour.test/throws");

    expect(response.status).toBe(500);
    expect(messages(takeProblems())).toStrictEqual([
      "The handler for GET http://neighbour.test/throws threw: the body didn't parse",
    ]);
  });

  test("doesn't record a network error that a handler answers with", async () => {
    const { takeProblems } = open();

    await expect(fetch("http://neighbour.test/fails")).rejects.toThrow(TypeError);

    expect(takeProblems()).toStrictEqual([]);
  });

  test("returns each problem once", async () => {
    const { takeProblems } = open();
    await fetch("http://neighbour.test/throws");
    takeProblems();

    expect(takeProblems()).toStrictEqual([]);
  });
});
