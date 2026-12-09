import { stdSerializers } from "pino";
import { z } from "zod";

// What an error's own fields may hold that is safe and useful to log. Any other
// field, such as the row on Slonik's validation error, could hold domain data.
const codeField = z.object({ code: z.union([z.string(), z.number()]) });
const issuesField = z.object({
  issues: z.array(
    z.object({ path: z.array(z.union([z.string(), z.number()])), code: z.string().optional() }),
  ),
});

/**
 * An error as it is logged: its type, message and stack, with its causes' messages
 * and stacks, its code, and the path and code of each validation issue
 * (docs/patterns/observability.md rule 13).
 */
export const serializeError = (error: unknown): unknown => {
  if (!(error instanceof Error)) {
    // Only the kind, because a thrown value could hold anything.
    return { type: typeof error, message: "a value that isn't an error was thrown" };
  }
  const { type, message, stack } = stdSerializers.err(error);
  return {
    type,
    message,
    stack,
    ...codeField.safeParse(error).data,
    ...issuesField.safeParse(error).data,
    ...(error instanceof AggregateError && {
      aggregateErrors: error.errors.map((inner) => serializeError(inner)),
    }),
  };
};
