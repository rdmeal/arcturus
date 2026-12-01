import type { AnyHandler } from "msw";
import { setupServer } from "msw/node";

export type { AnyHandler } from "msw";

/** The MSW server behind the `network` fixture. */
export type Network = ReturnType<typeof setupServer>;

const describeRequest = (request: Request): string => `${request.method} ${request.url}`;

/**
 * An MSW server answering with `handlers`, which fails any request no handler
 * matches (docs/adr/0033-fake-outbound-http-in-tests-with-msw.md).
 *
 * The code under test may treat that failure, or the 500 MSW answers when a
 * handler throws, as a neighbour's. So each is also recorded, and
 * `takeProblems` returns those recorded since it was last called.
 */
export const startNetwork = (
  handlers: readonly AnyHandler[],
): { readonly network: Network; readonly takeProblems: () => Error[] } => {
  const network = setupServer(...handlers);
  const problems: Error[] = [];
  network.events.on("request:unhandled", ({ request }) => {
    problems.push(new Error(`No handler matches ${describeRequest(request)}`));
  });
  network.events.on("unhandledException", ({ request, error }) => {
    problems.push(
      new Error(`The handler for ${describeRequest(request)} threw: ${error.message}`, {
        cause: error,
      }),
    );
  });
  network.listen({ onUnhandledFrame: "error" });
  return { network, takeProblems: () => problems.splice(0) };
};

/** Throws the `problems` a test's outbound calls met, if any. */
export const throwProblems = (problems: readonly Error[]): void => {
  if (problems.length > 0) {
    throw new AggregateError(
      problems,
      `A test's outbound calls failed in a way no neighbour would:\n${problems.map(({ message }) => message).join("\n")}`,
    );
  }
};
