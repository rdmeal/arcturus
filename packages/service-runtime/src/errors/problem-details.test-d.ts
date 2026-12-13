// Type-checked by `vp check`, never run: the client's error type must match
// what a route's declared problem response infers through Hono's JSONParsed,
// which makes an optional property `| undefined`, or the client sees a union.
import { expectTypeOf } from "vite-plus/test";

import type { ProblemDetails } from "./problem-details.ts";

interface ExpectedProblemDetails {
  type: "about:blank";
  title: string;
  status: number;
  detail: string;
  code: string;
  issues?: { path: string; code: string; message: string }[] | undefined;
}

expectTypeOf<ProblemDetails>().toEqualTypeOf<ExpectedProblemDetails>();
