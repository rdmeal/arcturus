import type { z } from "zod";

import type { ProblemIssue } from "./problem-details.ts";

/** Thrown for a failed request validation, so the error handler answers 400. Services never throw it. */
export class RequestValidationError extends Error {
  readonly issues: ProblemIssue[];

  constructor(issues: ProblemIssue[]) {
    super("The request is not valid.");
    this.name = "RequestValidationError";
    this.issues = issues;
  }
}

const toIssue = (issue: z.core.$ZodIssue): ProblemIssue => ({
  path: issue.path.map(String).join("."),
  code: issue.code,
  message: issue.message,
});

/** The error every request validator throws for a failed zod parse. */
export const requestValidationError = (error: z.core.$ZodError): RequestValidationError =>
  new RequestValidationError(error.issues.map(toIssue));
