---
type: idea
summary: Carry out the max-lines decision — patterns say a test file mirrors its subject, the lint config skips blank lines and comments and turns max-lines off for tests, and job-release.test.ts goes back into server.test.ts.
scopes: [arcturus]
raised-in: service-foundation 13
---

# Test files mirror their subject, with max-lines off for tests

## The problem

[Lint tests strictly, except where a rule's purpose doesn't fit them](../../docs/adr/0056-lint-tests-strictly-except-where-a-rule-doesnt-fit.md) turns `max-lines` off for test-only files, so test files aren't split by line count. The patterns, the lint config and ticket 13's ad hoc split don't reflect that yet.

## What we know

- `vite.config.ts` still runs `max-lines` at Oxlint's default everywhere, and its comments cite ADR 0047, which 0056 supersedes. [Linting](../../docs/develop/linting.md)'s list of test-only exceptions names only `no-magic-numbers`.
- `packages/service-runtime/src/job-release.test.ts` tests `startServer` ("startServer with a worker"), and repeats about 30 lines of `server.test.ts`'s stdout-reading code. It was split out only for the line limit.
- [child-process-test](../../docs/patterns/child-process-test.md) has no rule naming a test file after its subject. [service-api-test](../../docs/patterns/service-api-test.md) rule 1 names files after their slice or file, but doesn't say a subject's tests split only when the subject does.

## What needs settling

Nothing: all of it was settled in the discussion that led to ADR 0056. What's left is to write it down and do it:

- **Patterns:** child-process-test gains a rule that the test file is named after the module whose behaviour it observes (`server.test.ts` for `startServer`), and splits only when that module splits. service-api-test rule 1 gains "split only when the subject splits".
- **Lint config:** `max-lines` gets `skipBlankLines: true` and `skipComments: true`, `max` staying at 300, for every file, with its reason. The test-only override turns it off, with the reason "a test file grows with its subject's behaviour; the subject's own size is linted". `vite.config.ts`'s ADR 0047 comments point at 0056, and Linting's exceptions list gains `max-lines`.
- **Tests:** `job-release.test.ts` merges back into `server.test.ts`, with one `startFixture` that takes the fixture, its arguments, and what to wait for (the port, or given log messages), keeping child-process-test rule 5's one helper per file.
