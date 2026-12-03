---
name: review-ticket
description: Adversarially review the work on a branch — a ticket's committed and uncommitted changes against its ticket, spec, plan, ADRs and patterns, or any branch without a ticket — trying to disprove each finding before writing it, and append a round of findings with a verdict to a review file in scratchpad/reviews/ for /address-review to settle with the developer. Run again for another round.
disable-model-invocation: true
argument-hint: "[ticket path | feature NN] [focus …] [full]"
---

# Review Ticket

Review the work on a branch as a sceptical reviewer who didn't write it, and record what you find in a **review file**. You change nothing else: `/address-review` puts each finding to the developer, who rules on it, and the fixes are made there. Then you can be run again for another round, as many times as the developer likes.

**Your value is in what the author missed.** The author has already checked that the work does what they meant. Look for where what they meant was wrong, where the code doesn't do it, and where the record of it isn't honest. A finding the author would dismiss in one sentence wastes the developer's time, so try to disprove each one before you write it down. **Finding nothing that matters is a valid result:** never pad a round to look thorough.

**Unlike the other skills, read as widely as you need.** A review that stays inside the diff misses the callers it breaks.

## 1. Find the work

What the user asked for: $ARGUMENTS

- **A ticket path, or a feature and number** (`tournament-seeding 02`): that ticket, its plan and its spec, in `specs/active/<feature>/` or `specs/archive/<feature>/`.
- **Nothing:** the ticket for the current branch, `ticket/<feature>-NN-<slug>`. On any other branch, review it without a ticket.
- **A focus** (anything else, such as "focus on readability" or "the retry logic"): look at everything as usual, but spend most of the effort there, and say so in the round.
- **`full`:** review the whole branch, even in a later round.

**The work** is everything on the branch compared with where it left `main`: the commits since `git merge-base HEAD origin/main`, uncommitted changes, and untracked files that aren't ignored. If `origin/main` looks out of date (it's behind `main`, or the branch's base is far behind), say so in the round, and suggest the developer fetches before the next one.

**If this conversation wrote the work,** or watched it being written, say so and ask whether to carry on. A fresh session is less attached to the code's choices.

## 2. Find the review file

- **A ticket:** `scratchpad/reviews/<feature>-NN.md`.
- **No ticket:** the newest `scratchpad/reviews/adhoc/*-<branch-slug>.md` for this branch, or a new `scratchpad/reviews/adhoc/<YYYY-MM-DD>-<branch-slug>.md` with today's date. In the slug, a `/` in the branch name becomes `-`.

**If the file has rounds already,** this is a later round (section 7). Check the last round first: if any finding in it has no **Ruling**, or a ruling to fix and no **Outcome**, stop and suggest `/address-review`. A new round on top of unsettled findings would review a moving target.

## 3. Read, in this order

The order matters. The plan explains the author's reasoning, and reading it first talks a reviewer into agreeing with it.

1. **What was asked:** the ticket, and from the spec the user stories it delivers, its Decisions and Testing sections.
2. **What was done:** the full diff (`git diff <base>` covers commits and uncommitted changes together; read untracked files whole), and the code around it that it calls or that calls it. Note your suspicions as you go.
3. **The rules that govern it:** the ADRs the ticket, spec or plan link, and the ADRs and patterns that cover the kinds of code changed (`grep -H '^summary:'` across `docs/adr/`, `docs/patterns/` and the scopes' folders). Also `.claude/rules/`, the glossaries for the scopes touched, and `docs/develop/code-principles.md`.
4. **The author's account:** the plan, its Planning decisions and Notes, and the commit messages. Use it to drop suspicions it answers, and to find deviations it doesn't record.

Without a ticket, the branch's commits and the developer's focus are what was asked.

## 4. Look for

1. **The promise:** every box in the plan is `[x]` (a `[ ]` or `[~]` is a Must finding, not a reason to stop). Each acceptance criterion's test really proves it: read the test and ask whether it could pass with the behaviour broken.
2. **Correctness:** edge cases, failures and retries, concurrency, data loss, resource leaks, security and trust boundaries.
3. **Tests:** they test behaviour through the public boundary, not internals. Gaps where a likely bug has no test. Tests that can't fail. Tests a commit says weren't seen to fail deserve a closer look.
4. **The rules:** ADRs, patterns, `.claude/rules/`, glossary terms and scope boundaries (`docs/develop/codebase.md`).
5. **Maintainability:**
   - Is the code easy to read, and is everything well named?
   - Is it easy to change, with small units, low coupling, and no needless complexity or repetition?
   - Do the tests survive refactoring, so the implementation can change without rewriting them and they still cover it?

   Judge against the patterns, `.claude/rules/` and `docs/develop/code-principles.md`, and cite which. A point that rests only on taste is at most Small, and says so.

6. **As a template:** code that later work will copy, such as a first exemplar or a new kind of code, deserves more care, because its flaws multiply.
7. **Docs:** every documented fact the change alters is updated in its home (the `writing-docs` skill says where homes are). Exemplars name code that exists and shows the pattern.
8. **The record:** deviations from the plan that aren't in its Notes, work beyond the ticket, and follow-ups noticed but given no home (a `Follow-up:` or `Possible pattern:` line in Notes with no `→`).

Leave out anything the formatter, lint or type checker would catch. CI runs them.

## 5. Test each finding

Before writing a finding down, try to disprove it: look for the code, test, ADR or Note that answers it. Drop it if you find one, or if you can't say what goes wrong and when.

Each finding gives its **evidence**, as one of:

- **run:** what you ran and what it showed;
- **read:** where, by file and symbol (or a library's file and line);
- **inferred:** the reasoning, and the command that would settle it.

Running things:

- Run targeted commands freely: one test file, a small script, a library's behaviour.
- To experiment with the code, such as breaking it to see whether a test notices, work in a temporary copy outside the working tree, never in the working tree itself. The developer's work, committed or not, is theirs.
- Don't run the full suites; CI does that. If a command can't be run here, give it under the evidence instead.

**Severity:**

- **Must:** wrong, unproven, or against an ADR or pattern. Blocks merging.
- **Should:** worth doing in this branch.
- **Small:** a few words each. Take it or leave it.

## 6. Write the round

Append the round to the review file, creating it with its heading if it's new. Change nothing earlier in the file: rulings and outcomes belong to `/address-review`.

```md
# Review: {feature} NN, {ticket title}

## Round 1, at `{short hash}`{ + uncommitted changes} (base `{short hash}`)

- **Date:** {YYYY-MM-DD}
- **Focus:** {the developer's focus, or "none"}
- **How it was checked:** {what was read and run, in a line or two; anything you couldn't run}
- **Verdict:** {Fix first: 2 Must, 1 Should | Ready | Ready, with 2 suggestions}

{One short paragraph: your overall view of the work.}

### R1.1 Must: {the problem, in one line}

**Where:** `{path}`, `{symbol}`

**Problem:** {what goes wrong, when, and why it matters}

**Evidence:** {run | read | inferred}: {…}

**Suggested fix:** {the smallest fix that solves it, and the test that would prove it}

**Ruling:**

**Outcome:**

### R1.2 …

### Worth keeping

- {a choice that works well, which a fix shouldn't undo}
```

- **Without a ticket,** the heading is `# Review: {branch}`.
- **IDs are `R<round>.<n>`,** numbered across the round, Must first, then Should, then Small. Small findings get IDs too, so each can be ruled on, but keep their Problem to a line and leave out Evidence when it's obvious.
- **The verdict** is Fix first if any finding is Must, otherwise Ready.
- **Worth keeping** is short. Leave it out if nothing stands out.

## 7. A later round

A later round reviews what changed since the last one, not the whole branch again (unless `full`):

1. **Start with the earlier outcomes**, as a table under the round's heading: each earlier finding ruled to be fixed, with its outcome and your view (verified, partly fixed or not fixed). A fix that falls short becomes a new finding that names the old ID.
2. **Review the changes since the last round:** `git diff <last round's hash>`, plus uncommitted changes. If the last round was at "+ uncommitted changes", this includes those again, which is correct: you can't tell which of them changed. Read the code the changes affect, not only the changed lines.
3. **Don't raise a rejected finding again** unless you have new evidence. Then name the old ID and say what's new.

The order of reading in section 3 still applies.

## 8. Report

- The review file's path and the round.
- The verdict, and a line for each Must and Should.
- Next: `/address-review`, in the session where the work is being done. Then run this skill again for another round, or `/finish-ticket` once the verdict is Ready and every finding is settled.
