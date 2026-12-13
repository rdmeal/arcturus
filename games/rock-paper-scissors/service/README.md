# @arcturus/rock-paper-scissors-service

The rock-paper-scissors game service. So far it only serves its manifest.

It's built like every service: see the [service composition root](../../../docs/patterns/service-composition-root.md) pattern. It has no database or job worker yet.

## Running it

From the repository root, `vp run --filter @arcturus/rock-paper-scissors-service dev` starts it with file watching on port 3100, reading `.env.development`. Its API page, for sending it requests from a browser, is at `http://localhost:3100/docs`, as [Local development](../../../docs/develop/local-development.md#api-pages) describes. The `start` script starts it without watching.

## Testing

From the repository root, with Docker running, `vp test games/rock-paper-scissors/service`.
