import { context, createContextKey, trace } from "@opentelemetry/api";
import type { Attributes } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";

export type ContextFields = Record<string, string | number | boolean>;

// Without a context manager, OTel's API drops the context across `await`.
// The SDK, loaded first through `--import`, registers its own, so this one
// only takes effect when the SDK isn't running, as in tests.
const contextManager = new AsyncLocalStorageContextManager();
if (context.setGlobalContextManager(contextManager)) {
  contextManager.enable();
}

// OTel contexts are immutable, so a scope holds one mutable object that
// `annotate` adds to, and every later context in the scope shares it.
class Scope {
  readonly fields: ContextFields = {};
}

const scopeKey = createContextKey("arcturus.context-scope");

const scopeFields = (): ContextFields | undefined => {
  const scope = context.active().getValue(scopeKey);
  return scope instanceof Scope ? scope.fields : undefined;
};

/** Span attributes for context fields: `matchId` becomes `arcturus.match_id`. */
export const spanAttributes = (fields: ContextFields): Attributes =>
  Object.fromEntries(
    Object.entries(fields).map(([name, value]) => [
      `arcturus.${name.replaceAll(/[A-Z]/gu, (letter) => `_${letter.toLowerCase()}`)}`,
      value,
    ]),
  );

/**
 * Adds fields to the active span and to every later log line of the current
 * request or job. Outside a request or job, only the span gets them.
 */
export const annotate = (fields: ContextFields): void => {
  trace.getActiveSpan()?.setAttributes(spanAttributes(fields));
  const current = scopeFields();
  if (current !== undefined) {
    Object.assign(current, fields);
  }
};

export const withContextFields = <T>(fn: () => T): T =>
  context.with(context.active().setValue(scopeKey, new Scope()), fn);

export const currentContextFields = (): ContextFields => ({ ...scopeFields() });
