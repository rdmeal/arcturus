---
type: idea
summary: Decide whether service-testing and test-database should be grouped in folders by capability, as the codebase guide asks once a package's src/ has more than a handful of files.
scopes: [arcturus]
raised-in: shared-package-layout 01
---

# The test packages follow the codebase guide's rule for grouping a package

## The problem

The codebase guide's [Inside a package](../../docs/develop/codebase.md#inside-a-package) section says that once a package's `src/` has more than a handful of files, they're grouped in folders by capability. `service-runtime` was grouped when that rule was written. `@arcturus/service-testing` (15 files) and `@arcturus/test-database` (10 files) are still flat, and nothing says whether that breaks the rule or whether they're below the threshold. The next reader can't tell, and neither can the next package that grows.

## What we know

- `service-testing`'s files would split into many small capabilities: the network and its start-up, jobs, captured logs, the test clock, problem responses, and the `db` fixture with direct database access. Most folders would hold one or two files, which may be the case "a handful" is meant to leave flat.
- `test-database` is one capability (the Postgres container, templates and cloning), so grouping it would probably mean a single folder, which adds nothing.
- Moving files is cheap and safe: services import only through the packages' exports, and none of them changes. The pattern exemplars that name these files would move too, the [service API test](../../docs/patterns/service-api-test.md) pattern's among them.
- Rewording the rule as "once a capability has several files of its own" would settle it without a move, but that commits to one reading of "a handful".

## What needs settling

- What "a handful" measures: files in `src/`, or files per capability.
- Given that answer, whether either package is grouped, and if so, into which folders.
