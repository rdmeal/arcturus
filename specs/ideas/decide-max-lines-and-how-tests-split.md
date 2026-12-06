---
type: idea
summary: Decide whether to keep oxlint's default max-lines (300) for test files, and if it stays, settle how tests are split once one file outgrows it — several test files per API endpoint or per runtime module.
scopes: [arcturus]
raised-in: service-foundation 13
---

# Test files are split by a settled rule, under a line limit we chose

## The problem

`eslint/max-lines` comes in with the `pedantic` category, which [Lint with strict categories and named picks](../../docs/adr/0047-lint-with-strict-categories-and-named-picks.md) enables as a whole. Nothing in the repo configures it, so it runs at oxlint's default: 300 lines per file, counting blank lines and comments. `vite.config.ts` switches `max-lines-per-function` off for tests, because `describe` blocks grow long by design, but leaves `max-lines` on.

Ticket 13's shutdown tests took `packages/service-runtime/src/server.test.ts` past 300 lines. The tests for releasing jobs moved to their own file, `src/job-release.test.ts`, with their own fixture helper. That follows [child-process-test](../../docs/patterns/child-process-test.md) rule 5, which keeps a fixture's helper in its test file, but it repeats about 30 lines of the stdout-reading code in `server.test.ts`. The split was chosen ad hoc. The next file to outgrow the limit has no rule to follow.

## What we know

- **Keep 300 for tests:** files stay short, but splitting becomes routine. Each split needs a rule for what goes where, and fixture helpers either repeat or move out of the test file.
- **Raise the limit, or switch it off for tests,** as `max-lines-per-function` already is: no splitting by line count. A file can then grow without bound, so how big a test file may get is left to review.
- **Skip blank lines and comments** (`skipBlankLines`, `skipComments`): fewer splits, with the same rule.
- [Service API tests](../../docs/patterns/service-api-test.md) rule 15 gives each API test file one `describe`, named after its endpoint. That assumes one file per endpoint. If an endpoint needs more than one file, the pattern has to say how they're named and divided, for example by behaviour (`create-tournament.validation.test.ts`), and how they share their setup functions under rule 6.
- Sharing a spawn-and-read-lines helper between child-process test files, for example in `test/` next to `capture-log.ts`, would change child-process-test rule 5.

## What needs settling

- Whether `max-lines` stays for test files, and at what limit and with which options. That is a follow-up to ADR 0047.
- If it stays: how one endpoint's or module's tests split across files, and where shared helpers and fixtures live then. That's a change to the service-api-test and child-process-test patterns.
