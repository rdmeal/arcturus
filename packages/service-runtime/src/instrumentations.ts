import type { Instrumentation } from "@opentelemetry/instrumentation";
import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { PinoInstrumentation } from "@opentelemetry/instrumentation-pino";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";

/** Incoming and outgoing HTTP, including Node's `fetch`. */
export const httpInstrumentations = (): Instrumentation[] => [
  new HttpInstrumentation(),
  new UndiciInstrumentation(),
];

/**
 * Every instrumentation a service runs with, and no others:
 * docs/adr/0041-start-opentelemetry-from-service-runtime-with-import.md
 */
export const instrumentations = (): Instrumentation[] => [
  ...httpInstrumentations(),
  new PgInstrumentation(),
  new PinoInstrumentation(),
];
