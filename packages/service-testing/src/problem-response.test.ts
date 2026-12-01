import { describe, expect, test } from "vite-plus/test";

import { problemResponse } from "./problem-response.ts";

describe("problemResponse", () => {
  test("answers problem details with the status and its title", async () => {
    const response = problemResponse(503);

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
    expect(await response.json()).toStrictEqual({
      type: "about:blank",
      title: "Service Unavailable",
      status: 503,
      detail: "The request failed.",
      code: "request-failed",
    });
  });

  test("titles a 422 as our services do, with the overrides given", async () => {
    const response = problemResponse(422, { code: "too-many-players" });

    expect(await response.json()).toMatchObject({
      title: "Unprocessable Content",
      status: 422,
      code: "too-many-players",
    });
  });
});
