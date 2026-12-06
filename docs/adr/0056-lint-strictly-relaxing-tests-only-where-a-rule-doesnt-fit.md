---
type: adr
status: accepted
date: 2026-12-06
summary: Keep Oxlint's correctness, suspicious, pedantic and perf categories on as errors, with named picks from restriction and style, and lint tests as strictly on correctness and type safety, while turning off for tests by name any rule whose purpose doesn't carry over to them, such as max-lines.
tags: [tooling]
supersedes: [./0047-lint-with-strict-categories-and-named-picks.md]
---

# Lint strictly with Oxlint's categories, relaxing tests only where a rule doesn't fit

## Context

[Lint with Oxlint's strict categories, plus named picks](./0047-lint-with-strict-categories-and-named-picks.md) turned on Oxlint's `correctness`, `suspicious`, `pedantic` and `perf` categories wholesale, and said tests are linted as strictly as production code, with `no-magic-numbers` as the only exception. Lint is run by `vp check`, and any warning fails it (see [Build, test, lint and format with Vite+](./0017-build-test-lint-and-format-with-vite-plus.md)).

`pedantic` brings in `eslint/max-lines`, which nothing configured, so it ran at Oxlint's default: 300 lines per file, blank lines and comments included. In service-foundation ticket 13, the shutdown tests took `packages/service-runtime/src/server.test.ts` past it. The tests for releasing jobs moved to their own file, `job-release.test.ts`, although their subject is still `startServer`, and about 30 lines of the fixture's stdout-reading code were repeated in it. The split followed no rule, and the next file to reach the limit would have none either.

`max-lines` exists to flag a module with too many responsibilities, which is hard to hold in your head as a whole. That purpose doesn't carry over to tests:

- A test file's length follows how much its subject does. `worker.test.ts` is long because `worker.ts` has many behaviours, not because its tests are badly designed.
- Each test is independent and read on its own, so a long test file isn't hard to change the way a long module is.
- A subject that does too much is already caught by `max-lines` on the subject itself, and splitting the subject splits its tests with it.
- Splitting a test file while its subject stays whole costs a naming rule, repeated or relocated helpers, and test files that no longer map to a source file.

`eslint/max-lines-per-function` was already off for all files, because `describe` blocks grow long by design and function size is judged in review.

## Decision

We will lint strictly, as before:

- **Categories:** `correctness`, `suspicious`, `pedantic` and `perf` are on wholesale, as errors. `style`, `restriction` and `nursery` are off as categories.
- **Plugins:** Oxlint's built-in `import`, `node` and `promise` plugins are on, alongside `unicorn`, `typescript`, `oxc` and `vitest`.
- **Named picks:** a rule from `restriction` or `style` is turned on by name, with a one-line reason in the config.
- **Noisy rules:** a rule inside a chosen category that fights our patterns is turned off by name, with a reason. Everything else stays an error.

Tests are linted as strictly as production code on everything that guards correctness and type safety. We will never relax those rules for tests. A rule whose purpose doesn't carry over to tests may be turned off by name for the test code it doesn't fit, with its reason in the config. Today that means:

- `no-magic-numbers`, for all test-only code, because a test's numbers are its data;
- `max-lines`, for test files (`*.test.ts`) only, because a test file grows with its subject's behaviour, and the subject's own size is linted. Test-only modules, such as the shared harness, its helpers and endpoint mocks, keep it: they are modules with responsibilities of their own, and no subject to mirror.

These are examples, not a closed list. A later rule of the same kind needs only its config line and reason, not a new ADR.

`vite.config.ts` holds the full list of rules and their settings, and [Linting](../develop/linting.md) explains them to contributors.

## Consequences

- Everything [Lint with Oxlint's strict categories, plus named picks](./0047-lint-with-strict-categories-and-named-picks.md) gave still holds: strict checking from the first service onwards, a reason beside every rule turned on or off, and new findings to fix or turn off by name when Oxlint is upgraded.
- Test files aren't split by line count. A test file mirrors its subject and splits only when the subject does, as the [child-process test](../patterns/child-process-test.md) and [service API test](../patterns/service-api-test.md) patterns say. How big a test file gets is judged in review.
- `job-release.test.ts` goes back into `server.test.ts`.
- `max-lines` also counts only code (`skipBlankLines` and `skipComments`), so documenting a file never pushes it towards a split. That is a config setting with its reason, like any other rule's.
- Turning off a rule for tests now calls for a judgement about its purpose. The line is drawn at correctness and type safety, which are never relaxed for tests.

## Alternatives considered

- **Keep `max-lines` on for tests, as 0047 worded it:** splits become routine, and they need a rule for naming split files and sharing their helpers that exists only because of the count.
- **A higher limit for tests only (say 500):** delays the split rule rather than removing the need for it.
- **Add a narrow ADR beside 0047 for the one exception:** 0047 would still say `no-magic-numbers` is the only exception, and every later exception would need another ADR.
- **Relax type-safety rules in tests,** as is common (rejected in 0047 too): shorter test code, but tests that lie about types.
