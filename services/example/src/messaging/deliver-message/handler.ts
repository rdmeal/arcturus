import { annotate, log, NotFoundError, RuleViolationError } from "@arcturus/service-runtime";

import type { Deps } from "../../app.ts";
import { InboxError } from "../../clients/inbox/inbox.ts";
import { markDelivered, selectMessageToDeliver } from "./queries.ts";
import type { DeliverMessagePayload } from "./schemas.ts";

const conflict = 409;
const unprocessableContent = 422;

// The statuses that mean the inbox will never accept this message. Any other
// failure may pass, or be fixed, so the job is left to retry.
const permanentStatuses = new Set([conflict, unprocessableContent]);

const asDeliveryError = (error: unknown): unknown =>
  error instanceof InboxError && permanentStatuses.has(error.status)
    ? new RuleViolationError("delivery-rejected", "The inbox rejected the message.", {
        cause: error,
      })
    : error;

// A job can run more than once, so a delivered message isn't sent again. The
// call is made outside any transaction (docs/patterns/database-transaction.md).
export const deliverMessage = async (
  deps: Pick<Deps, "db" | "clock" | "inbox">,
  payload: DeliverMessagePayload,
): Promise<void> => {
  annotate({ messageId: payload.messageId });
  const message = await deps.db.read((connection) =>
    selectMessageToDeliver(connection, payload.messageId),
  );
  if (message === null) {
    throw new NotFoundError("message-not-found", "No message has this ID.");
  }
  if (message.deliveredAt !== null) {
    log.debug("the message was already delivered");
    return;
  }
  try {
    await deps.inbox.receiveMessage({ messageId: payload.messageId, body: message.body });
  } catch (error) {
    throw asDeliveryError(error);
  }
  await deps.db.transaction((connection) =>
    markDelivered(connection, { id: payload.messageId, deliveredAt: deps.clock.now() }),
  );
  log.debug("message delivered");
};
