# @arcturus/example-service

A temporary example service with a small message domain. Its `messaging` area sends a message (`POST /messaging/send-message`), which queues a `messaging.deliver-message` job, and reads it back with whether it has been delivered (`GET /messaging/get-message`). The job posts the message to `DELIVERY_URL`, and its `inbox` area receives it (`POST /inbox/receive-message`, idempotent on the message's ID) and lists what it has received (`GET /inbox/list-received-messages`). It proves the shared runtime, the test harness and the patterns in a real package, and holds the patterns' exemplars until real services replace it. It will then be deleted.

It's built like every service: see the [service composition root](../../docs/patterns/service-composition-root.md) pattern.

## Running it

Start Postgres first with `vp run infra:up`. Then, from the repository root, `vp run --filter @arcturus/example-service dev` migrates its database and starts it with file watching on port 3900, reading `.env.development`, which sets `DATABASE_URL` to its local database and `DELIVERY_URL` to its own inbox. The job worker runs in the same process. Its API page, for sending it requests from a browser, is at `http://localhost:3900/docs`, as [Local development](../../docs/develop/local-development.md#api-pages) describes. The `start` script starts it without migrating or watching. Its traces and logs show in Grafana, as [Local development](../../docs/develop/local-development.md#traces-and-logs) describes.

Its database scripts (`db:watch`, `db:reset`, `db:commit` and `db:uncommit`) are described in the [database migration](../../docs/patterns/database-migration.md) pattern.

## Testing

From the repository root, with Docker running, `vp test services/example`. Each test gets its own database, cloned from the service's migrated template.
