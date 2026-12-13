// Type-checked by `vp check`, never run: the client's error type must keep the
// shape it had before it was inferred from `problemDetails`.
import { expectTypeOf } from "vite-plus/test";

import type { ProblemDetails } from "./problem-details.ts";

interface ExpectedProblemDetails {
  type: "about:blank";
  title: string;
  status: number;
  detail: string;
  code: string;
  issues?: { path: string; code: string; message: string }[];
}

expectTypeOf<ProblemDetails>().toEqualTypeOf<ExpectedProblemDetails>();
