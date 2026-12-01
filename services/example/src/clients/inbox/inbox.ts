import { z } from "zod";

// The client's own view of the inbox's endpoint, as a client of another
// service would have, rather than the inbox slice's schema.
export const receiveMessageRequest = z.object({ messageId: z.uuid(), body: z.string() });

export type ReceiveMessageRequest = z.infer<typeof receiveMessageRequest>;

/** The inbox answered with an error. What that means is for the caller to decide. */
export class InboxError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`The inbox answered ${status}`);
    this.name = "InboxError";
    this.status = status;
  }
}

export interface InboxClient {
  /** Posts a message to the inbox, throwing an `InboxError` if it answers with an error. */
  readonly receiveMessage: (request: ReceiveMessageRequest) => Promise<void>;
}

// Well below the time a service has to shut down.
const timeoutMs = 5000;

export const createInboxClient = (options: { url: string }): InboxClient =>
  Object.freeze({
    receiveMessage: async (request: ReceiveMessageRequest) => {
      const response = await fetch(options.url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(receiveMessageRequest.parse(request)),
        signal: AbortSignal.timeout(timeoutMs),
      });
      await response.body?.cancel();
      if (!response.ok) {
        throw new InboxError(response.status);
      }
    },
  });
