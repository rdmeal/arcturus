---
type: skill-guide
---

# review-ticket

Has Claude review the work on a branch as a sceptical reviewer who didn't write it. It looks for what the author missed, tries to disprove each finding before writing it down, and appends a round of findings with a verdict to a review file. It changes nothing else: you rule on each finding with [address-review](./address-review.md), and then you can run another round.

## When to use it

- After [implement](./implement.md) has finished a ticket's plan and you've run the follow-up commands it suggested. Run it in a **fresh session**: a session that wrote the code is a poor judge of it.
- Again after `/address-review`, for another round, as many times as you like.
- On any branch, with or without a ticket.

## How to use it

| You type                                  | Claude reviews                                                     |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `/review-ticket`                          | the current branch, against its ticket if it's a `ticket/…` branch |
| `/review-ticket tournament-seeding 02`    | that ticket's branch work                                          |
| `/review-ticket focus on the retry logic` | everything, but spending most of the effort on what you name       |
| `/review-ticket full`                     | the whole branch, even in a later round                            |

**The work** is everything on the branch since it left `main`: commits, uncommitted changes and untracked files. If `origin/main` looks out of date, Claude says so.

## What it looks at

Claude reads the ticket, spec and diff first, then the ADRs and patterns that govern the code, and the author's plan last, so the plan's reasoning doesn't talk it into agreeing. It reads as widely as it needs. It looks at:

- **the promise:** the plan is complete, and each acceptance criterion's test really proves it;
- **correctness:** edge cases, failures, concurrency, data loss, security;
- **tests:** they test behaviour, cover the likely bugs, and can fail;
- **the rules:** ADRs, patterns, `.claude/rules/`, the glossary and scope boundaries;
- **maintainability:** readable, well named and easy to change, with tests that survive refactoring, judged against the patterns, rules and [code principles](../develop/code-principles.md);
- **code others will copy,** which deserves more care;
- **docs:** every fact the change altered is updated in its home;
- **the record:** deviations missing from the plan's Notes, work beyond the ticket, and follow-ups given no home.

It leaves out anything the formatter, lint or type checker would catch, and it doesn't run the full test suites, because CI does. It may run targeted commands, and experiment in a temporary copy of the code, but it never changes your working tree.

## What you get

A round appended to the review file: `scratchpad/reviews/<feature>-NN.md` for a ticket, or `scratchpad/reviews/adhoc/<date>-<branch>.md` without one. The round has:

- the commit it reviewed, and whether it included uncommitted changes;
- a verdict: **Fix first** if any finding must be fixed, otherwise **Ready**;
- each finding, with an ID such as `R1.2`, a severity (**Must**, **Should** or **Small**), where it is, the problem, the evidence (run, read or inferred) and a suggested fix. Each has empty Ruling and Outcome fields for `/address-review` to fill in;
- what's worth keeping, so a fix doesn't undo it.

Finding nothing that matters is a valid result.

## Later rounds

A later round starts with a table of the earlier findings' outcomes, saying whether each fix holds up, then reviews only what changed since the last round. It doesn't raise a finding you rejected again unless it has new evidence. If the last round still has findings without a ruling, it stops and suggests `/address-review`.

Once the verdict is Ready and every finding is settled, run [finish-ticket](./finish-ticket.md).
