---
type: skill-guide
---

# implement

Builds a ticket by working through its plan from [plan-ticket](./plan-ticket.md), in a run of steps that needs nothing from you. Each step is checked, ticked in the plan and committed. The run stops at the first failure or decision. Any session can carry on a half-done plan, because the plan records which steps are done and what earlier sessions learned.

## When to use it

Once a ticket has a plan and it's committed. When the plan is complete, run the follow-up commands it suggests, then `/review-ticket`.

## How to use it

| You type                                  | Claude does                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `/implement`                              | every remaining step of the plan discussed in the conversation, or else the plan for the current `ticket/…` branch |
| `/implement tournament-seeding 02`        | every remaining step of that ticket's plan                                                                         |
| `/implement specs/active/…/plans/02-….md` | every remaining step of that plan                                                                                  |
| `/implement --steps 1`                    | one step, so you can look at each commit before the next                                                           |
| `/implement --mode orchestrate`           | every remaining step, done by Sonnet subagents, without asking who should do them                                  |

If it can't work out the plan, it lists the plans that still have steps left and asks.

## Who does the steps

Unless you pass `--mode` (`recommended`, `direct`, `orchestrate` or `brief`), Claude asks once for the whole run:

- **recommended per step:** Claude says which steps it would do directly and which it would orchestrate. Offered when the steps differ.
- **direct:** Claude does them in this session. Best for steps that need judgement, like the first code to follow a new pattern, or a step too small to be worth briefing.
- **orchestrate:** for each step, Claude writes a brief (the same one [to-agent-task](./to-agent-task.md) writes) and hands it to a Sonnet subagent. Then it checks the diff, runs the checks itself, and ticks and commits the step. Questions that would change the plan still come to you. Best for well-defined steps, because it keeps the main session's context small. Subagents run one at a time, since they share your working tree.
- **brief:** Claude runs `/to-agent-task`, which writes a brief for you to give to any agent, Claude or not. When it's done, run `/implement` again and say the step was done by an agent.

## Before it starts

It checks that you're on the plan's branch. If there are uncommitted changes, it asks what they are. After that it doesn't ask about your working tree again, unless a step has to change a file that has other uncommitted work in it. It never stashes or discards anything.

## What Claude reads

In orchestrate mode, Claude reads the plan and leaves the rest to the subagent. Otherwise it reads the plan, what the step's "Read first" names, the files the step changes and the tests next to them, and files it can name directly from those. It searches for exact symbols and links without asking. A broad search goes to a cheap read-only subagent and is mentioned in the report.

## Each step

- **Behaviour steps go test-first:** the step's test cases are written and seen to fail, then the code is written to make them pass. If the session can't run the tests, they're still written first, and the commit and report say they weren't seen to fail. Only the test cases the plan names are written; Claude suggests any others.
- **Prefactor steps** keep the existing tests passing.
- **Checks:** the step's own check, then format, lint and types, then any check specific to what changed. The rest is left to CI.
- **Patterns** are followed by their rules, and by their exemplar file where they have one. On a step that establishes a pattern, Claude fills in the doc's exemplar and may fill gaps in its rules. Changing an agreed rule stops for your decision.
- **Small deviations** (a helper, an extra import, a file the plan missed) are made and reported. **Anything that changes the plan** (a step's goal, a name later steps rely on, adding or reordering steps, a new dependency, going against an ADR or pattern) stops for your decision. Agreed changes go into the unticked steps and the plan's Notes. Ticked steps are never rewritten.
- **The commit** holds the code, its tests, the tick and any notes. Claude stages only the files that belong to the step, commits only on the ticket's branch, and never pushes or rewrites history.

## Checks that couldn't be run

If the session can't run a check, the step is committed and marked `[~]` instead of `[x]`, and the run carries on. At the end, Claude gives you the commands to run. When they pass, it ticks the steps they cover; if any fail, it fixes them in new commits. Later steps may have been built on code that turns out to be broken, so use `--steps 1` if that worries you.

## When the plan is complete

Claude checks that exemplars are still right, then lists the follow-ups noted along the way, each with the command that writes it up: `/to-adr`, `/to-pattern`, `/to-tickets`, `/to-idea`, or `/grill-me-with-docs` for an open question. Run the ones you want in the same session, and say which to drop, so that everything exists before the review. Then run `/review-ticket` in a fresh session.

## What you get

- A line as each step finishes.
- At the end, a line per step with its commit, then only what's worth saying: why it stopped, checks for you to run, deviations, tests not seen to fail, notes and follow-ups added.

If a step was done outside the session (by hand, or by an agent), tell Claude. It checks the diff against the step, runs the step's checks, and ticks and commits it if they pass.
