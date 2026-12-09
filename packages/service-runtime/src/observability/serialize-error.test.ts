import { SchemaValidationError } from "slonik";
import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { captureLog } from "../../test/capture-log.ts";
import { log } from "../index.ts";

// As zod reports an issue, which Slonik's type leaves the code out of.
const issues = [{ path: ["body"], message: "expected secret", code: "invalid_type" }];

const rowError = () =>
  new SchemaValidationError(
    { sql: "select body from messages where id = $1", values: ["secret-id"] },
    { body: "secret body" },
    issues,
  );

const logged = (error: unknown) => {
  const records = captureLog();
  log.error({ err: error }, "it failed");
  return records()[0];
};

describe("an error logged as err", () => {
  test("keeps its type, message, stack and code", () => {
    const error = Object.assign(new TypeError("the fetch failed"), { code: "ECONNREFUSED" });

    expect(logged(error)).toMatchObject({
      err: {
        type: "TypeError",
        message: "the fetch failed",
        code: "ECONNREFUSED",
        stack: error.stack,
      },
    });
  });

  test("keeps each validation issue's path and code, but not the row, the values or the SQL", () => {
    const record = logged(rowError());

    expect(record).toMatchObject({ err: { type: "SchemaValidationError" } });
    expect(
      z.object({ err: z.record(z.string(), z.unknown()) }).parse(record).err["issues"],
    ).toStrictEqual([{ path: ["body"], code: "invalid_type" }]);
    expect(JSON.stringify(record)).not.toMatch(/secret|select body/u);
  });

  test("keeps its cause's message, but not the cause's own fields", () => {
    const record = logged(new Error("the delivery failed", { cause: rowError() }));

    expect(JSON.stringify(record)).toContain("Query returned rows that do not conform");
    expect(JSON.stringify(record)).not.toMatch(/secret|select body/u);
  });

  test("keeps the errors inside an aggregate error, without their own fields", () => {
    const record = logged(new AggregateError([rowError()], "several failed"));

    expect(record).toMatchObject({
      err: { message: "several failed", aggregateErrors: [{ type: "SchemaValidationError" }] },
    });
    expect(JSON.stringify(record)).not.toMatch(/secret|select body/u);
  });

  test("drops a thrown value that isn't an error", () => {
    const record = logged({ body: "secret body" });

    expect(record).toMatchObject({ err: { type: "object" } });
    expect(JSON.stringify(record)).not.toContain("secret");
  });
});
