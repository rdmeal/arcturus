---
name: write-code
description: How agreed work is turned into committed code in this repo — what to read, test-first, following patterns, which deviations are fine, which checks to run and how to commit. Use only when another skill (implement, address-review, finish-ticket) hands over agreed work, such as a plan step or a ruled review finding, or a task brief points here. Not for ad hoc code changes the user asks for directly.
user-invocable: false
---

# Write code

How one piece of **agreed work** becomes a commit. The work is whatever the caller hands over: a plan step, a review finding the developer has ruled on, or a CI failure they've agreed to fix.

The caller chooses the work, records that it's done and reports to the developer. This skill covers everything between. It's written so that a run of work can go on without the developer, so stop only where it says to, and otherwise carry on and report.

**If a task brief sent you here,** the brief says what differs (you usually don't commit). Where the two disagree, follow the brief.

## Read

Read what the work names, not the codebase at large. Whoever agreed the work already decided what matters, and every extra file costs context.

- **What the work names:** its patterns, ADRs and docs, the files it changes, and the existing tests next to them.
- **Files named directly from those:** a module they import, or the type they use.
- **Precise searches** need no permission: callers of a named symbol, links to a path, a test by its name.
- **A broad search** (how something is done across the repo, listing whole directory trees) goes to a read-only Explore subagent on a cheap model, so its reading stays out of this context. Mention it in the report. If you can't start a subagent, make do with precise searches; if they aren't enough, stop and ask.
- **Glossaries:** agreed work usually gives the names. Read `docs/GLOSSARY.md`, or a scope's glossary (found through `docs/CONTEXT-MAP.md`), only when you have to name something it doesn't.

## Write

- **Behaviour changes go test-first.** Write the agreed test cases, run them and see them fail for the right reason, then write the code that makes them pass. A test that passes before the code exists proves nothing. **If the tests can't be run in this session,** still write them first, and say "not seen to fail" in the commit body and the report, so the reviewer knows which tests to distrust.
- **Write only the agreed test cases, and test behaviour, not internals.** Go through the public interface, the way a caller would, so the tests survive refactoring. If you think more are needed, suggest them in the report. A review finding may not name its tests: write the smallest set that would have caught it.
- **Prefactors change no behaviour.** The existing tests pass before and after.
- **Documentation has no tests.** Write the doc the work names.
- **Follow the patterns that apply:** their rules, and their exemplar file where they have one, not your own habits.
- **Work that establishes a pattern** is the first code to follow it, so the doc is the spec and there's no exemplar yet. Writing the code often shows where the rules fall short:
  - **A gap or clarification** that doesn't change what a rule says: edit the pattern doc and report it. The doc and its first exemplar should merge in agreement.
  - **A change to an agreed rule:** stop and ask.
  - **The exemplar:** fill in the doc's Exemplar section in the same commit, as the `pattern` skill's "Exemplar" section describes, so the doc and its first example arrive together.
- **A pattern nobody named** (you're writing something later code should do the same way): don't write it up. Report it as `Possible pattern: <what, and which file shows it>`.
- **Use the names the work gives.**

## Deviations

Work is agreed before the code exists, so some detail will be off.

- **Small, within the goal: carry on,** and report it. For example, a private helper, an extra import, a different name for something local, or a file nobody listed that the goal needs.
- **Changes what was agreed: stop and ask.** For example:
  - the goal has to change;
  - a public name or signature that other work relies on has to change;
  - it goes against an ADR or a pattern;
  - it needs a dependency nobody agreed to.

## Check

Before each commit, run the checks that cover the changed code. CI runs the full set later, so don't run the whole test suite or every package's build.

1. **The work's own check:** the plan step's Check, or else the tests for the changed code.
2. **Format, lint and types.** Limit them to the changed paths if that's enough.
3. **Any check specific to what changed,** such as a package's build, migrations or workflows.

The commands are in `docs/develop/commands.md`.

- **A check fails:** fix your code and run it again. Stop and report, with the failing output, when the fix goes beyond the agreed work, when the failure suggests that the work itself is wrong, or when about three attempts have made no progress. Leave the changes uncommitted.
- **A check can't be run in this session:** that isn't a failure. Run the others, commit, and hand the exact command back to the caller as **pending**. Never report a check you didn't run as passed, and don't swap in a weaker one without saying so.

## Commit

One commit per piece of work, so that each can be reviewed on its own. It includes what belongs to the work: the caller's tick, plan notes, pattern doc edits.

- **Where:** on the branch for the work, never on `main`.
- **What:** stage explicit paths, never everything (`git add -A`, `git add .`). Leave other uncommitted changes alone. If one is in a file this work has to change, stop and ask before editing, because the commit would mix the two.
- **Message:** a Conventional Commit subject (see `docs/develop/pull-requests.md`), e.g. `feat: score a draw as half a point`. Add a body only when there's something to say: a deviation, tests not seen to fail, a check that's pending.
- **A later fix is a new commit.** Pull requests are squash-merged, so there's nothing to gain from rewriting history.
- **Never** push, amend, rebase, reset, stash, or skip hooks. The developer pushes, and decides what happens to their working tree.
- **If committing fails** (signing, a hook): stop and report it, with the changes left staged.

## Hand back

Give the caller:

- the commit, or why there isn't one;
- the files changed, with a few words on each;
- each check: passed, failed or pending, with its command;
- deviations, pattern doc edits, broad searches and tests not seen to fail;
- possible patterns, suggested tests, and anything a later session needs to know.
