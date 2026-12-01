import { STATUS_CODES } from "node:http";

import type { ProblemDetails } from "@arcturus/service-runtime";
import { HttpResponse } from "msw";

// Node still names 422 as it was before RFC 9110, which our services follow.
const titles: Record<number, string | undefined> = {
  ...STATUS_CODES,
  422: "Unprocessable Content",
};

/**
 * A neighbour's error answer, as our services send it
 * (docs/patterns/error-handling.md rule 5).
 */
export const problemResponse = (
  status: number,
  overrides: Partial<Omit<ProblemDetails, "status">> = {},
): Response => {
  const body: ProblemDetails = {
    type: "about:blank",
    title: titles[status] ?? "Error",
    status,
    detail: "The request failed.",
    code: "request-failed",
    ...overrides,
  };
  return HttpResponse.json(body, {
    status,
    headers: { "content-type": "application/problem+json" },
  });
};
