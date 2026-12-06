import { createRequire } from "node:module";

import { propagation, trace } from "@opentelemetry/api";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import {
  InMemorySpanExporter,
  SimpleSpanProcessor,
  TracerProvider,
} from "@opentelemetry/sdk-trace";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";

import { httpInstrumentations } from "../src/instrumentations.ts";

let exporter: InMemorySpanExporter | undefined;

const register = (): InMemorySpanExporter => {
  const memory = new InMemorySpanExporter();
  const provider = new TracerProvider({
    spanProcessors: [new SimpleSpanProcessor({ exporter: memory })],
  });
  trace.disable();
  trace.setGlobalTracerProvider(provider);
  propagation.disable();
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  registerInstrumentations({ tracerProvider: provider, instrumentations: httpInstrumentations() });
  // The instrumentations patch a module only when it is next required, and
  // Vitest has already imported `node:http` as ESM. The patch lands on objects
  // that ESM import shares, such as `Server.prototype`.
  createRequire(import.meta.url)("node:http");
  return memory;
};

/**
 * Records the spans finished from now on, with the HTTP and `fetch`
 * instrumentations a service runs with, and returns a reader for them. Tests
 * in a file run one at a time, so each starts with no spans.
 */
export const recordSpans = (): (() => ReadableSpan[]) => {
  exporter ??= register();
  exporter.reset();
  const recording = exporter;
  return () => recording.getFinishedSpans();
};
