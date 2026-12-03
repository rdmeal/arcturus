---
name: implement
description: Work through a ticket's plan in a run of steps — ask once who does them (this session directly, this session orchestrating Sonnet subagents, or a /to-agent-task brief for any other agent), then write, check, tick and commit each step without the developer, stopping at the first failure or decision. When every box is ticked, wraps up by listing the follow-ups to write up before review.
disable-model-invocation: true
argument-hint: "[plan path | feature NN] [--steps N] [--mode recommended|direct|orchestrate|brief]"
---

# Implement

Carry out a plan written by `/plan-ticket`. Each step is commit-sized and keeps the build green, and you commit each one when its checks pass, so a run of steps needs nothing from the developer. The run stops at the first failure or decision. Any session can pick up a half-done plan, because the plan says what is done (ticked steps), what comes next (the first unticked step) and what earlier sessions learned (Notes).

**Boxes have three states:**

- `[ ]` not done;
- `[x]` done, and its check passed;
- `[~]` done and committed, but this session couldn't run its check (see section 6).

**Steps are done in one of three ways:**

- **direct:** this session writes the code (section 4).
- **orchestrate:** this session briefs a Sonnet subagent per step, then checks, ticks and commits its work (section 8).
- **brief:** this session hands off to `/to-agent-task`, which writes a brief any agent can follow, Claude or not. The developer runs it, and a later `/implement` checks it (section 9).

**Keep this session cheap.** The planning session already decided what each step needs to read. Trust it. If a step turns out to need more, that's often worth a line in Notes so the next session doesn't rediscover it. When orchestrating, read even less: the subagent does the reading.

**This session is the plan's only writer,** whoever writes the code.

## 1. Find the plan

What the user asked for: $ARGUMENTS

- **A plan path, or a feature and number** (`tournament-seeding 02`): that plan, in `specs/active/<feature>/plans/`.
- **Nothing:** the plan discussed in this conversation, if there is one. Otherwise, work it out from the current branch name, `ticket/<feature>-NN-<slug>`. If neither works, list the plans in `specs/active/*/plans/` that still have `[ ]` or `[~]` boxes, and ask which one.
- **`--steps N`:** do up to N steps. Without it, do every remaining step.
- **`--mode …`:** who does the steps. It skips the question in section 2.

Then, before starting new steps:

- **The developer says a step was done elsewhere** (by hand, or by an agent from a brief): go to section 9.
- **The plan has `[~]` boxes:** resolve them first (section 6).
- **Every box is `[x]`:** go to the wrap-up (section 10).

## 2. Choose who does the steps

Unless `--mode` was given, ask **once for the whole run** with the AskUserQuestion tool, naming the steps about to run. Work out which way suits each step:

- **Orchestrate** suits well-defined steps: a prefactor, a step that follows an existing pattern closely, a documentation step with clear content. It keeps this session's context small.
- **Direct** suits a step that needs judgement: one with **Establishes** (the pattern doc may need gaps filled), one whose Notes or Context leave something open, or one so small that briefing it costs more than doing it.

Offer:

- **Recommended per step,** first, whenever the steps differ. Say which are direct and which are orchestrated, and why in a few words.
- **All direct** and **all orchestrate.** If every step suits the same way, put that one first and leave out the per-step option.
- **Brief:** for running the steps outside this session, on another tool or model, or in parallel with other work.

If a way was chosen earlier in this conversation for this plan, recommend it, but still ask.

**Brief:** call the Skill tool with `to-agent-task`, passing the plan and the steps (`step K`, or `steps K-M`). It does its own git check. Stop when it reports; there's nothing to tick yet.

## 3. Check git

Do this once, at the start of the run:

- **The branch** should be the plan's branch, `ticket/<feature>-NN-<slug>`. If it isn't, say what you see and ask.
- **Uncommitted changes:** earlier steps were committed, so these are the developer's edits, or a step that was interrupted. Show `git status --short` and ask what they are. Never stash, reset or discard anything.

After this, don't ask about the working tree again, except where `write-code` says to stop.

## 4. Do each step

Call the Skill tool with `write-code` before the first direct step. It covers reading, tests, patterns, deviations, checks and committing. What this skill adds:

1. **Read the plan in full** at the start. Notes can change what a step means, and Context explains the choices behind it. The step's work is its Goal, Files, Read first and Tests; read nothing else from Context.
2. **Do the step** as `write-code` says. The step's **Check** is the work's own check.
3. **Tick it** once the checks pass: `[x]`, or `[~]` if a check is pending. A ticked box tells every later session that the step is done and green, so it must never be ticked on hope.
4. **Add Notes** (section 5), then commit it all together: code, tests, docs, tick and notes.
5. **Say one line** (`Step 2 ✅ abc1234: Score a draw as half a point`, or `[~]` in place of the tick) and start the next step.

**Stop the whole run** at the first step that fails or needs a decision. Don't skip ahead to a step that looks independent: the plan is ordered, and independence is a guess. The earlier steps are committed, so nothing is lost.

### When the plan has to change

`write-code` says which deviations mean stopping to ask. For a plan, those also include adding, removing, splitting or reordering steps. Once the developer agrees, update the **unticked** steps to match, add a dated line to Notes, and carry on with the run. Never rewrite a ticked step or a `[~]` one; it describes work already committed.

## 5. Notes

Notes are for later sessions and for the review, not a log (the commits are the log). Add dated lines for:

- **What a later step or session needs,** and changes to the plan:

  ```md
  - 2026-11-16: Step 3 also touches `round-store.ts`: rounds must be saved with their outcome, which the plan missed.
  ```

- **A deviation that the review or the pull request should mention.** The PR's "Deviations from the plan" section is written from Notes.
- **Follow-ups,** so that they survive until the wrap-up:

  ```md
  - 2026-11-16: Possible pattern: rounds loaded with their outcome, shown in `round-store.ts`.
  - 2026-11-16: Follow-up: choose how long finished rounds are kept (idea)
  ```

  Name the home in brackets:

  | The follow-up                                                                | Home            |
  | ---------------------------------------------------------------------------- | --------------- |
  | A decision made on the way that's hard to reverse, surprising or a trade-off | `ADR`           |
  | Separate work whose intent and acceptance criteria are clear                 | `ticket`        |
  | Worth remembering, but something has to be settled first                     | `idea`          |
  | The feature can't be finished without settling it                            | `open question` |

  If the current ticket isn't right without it, it isn't a follow-up: it's a change to the plan. If it's not worth doing, leave it out.

## 6. Checks that couldn't be run

When `write-code` hands back a pending check, commit the step with `[~]` and carry on. At the end of the run, and at the start of the next if any are left:

1. **Collect the pending commands:** the Check of each `[~]` step, the test of each `[~]` criterion, and any others named in the commit bodies. Merge them into the fewest commands that still cover them all, and give them to the developer to run.
2. **They pass:** change every `[~]` they cover to `[x]`, in one commit.
3. **Any fail:** fix them with `write-code`, as new commits, then give the developer the commands again. The same stopping rules apply, so a fix that changes the plan stops and asks.

A later step whose own check passes doesn't clear an earlier `[~]`.

## 7. The acceptance-criteria step

The plan's last step has one box per criterion, each with the test that proves it at the test boundary. It's one commit, like any other step.

- For each criterion, run its test and tick the box when it passes (`[~]` if it can't be run here).
- If the named test doesn't exist yet, write it at the test boundary, then run it.
- If a criterion can't be proven as planned (the test can't be written at the boundary, or it fails and the fix isn't small), stop and ask.

## 8. Orchestrate: one Sonnet subagent per step

This session briefs, checks, ticks and commits; the subagent reads and writes the code. The brief and report are the same files `/to-agent-task` uses, so a later session can check the work the same way.

**Read** the plan in full, and keep in mind what the developer said in this conversation: it isn't on disk, so the brief is the only way the subagent learns it. Don't read the step's Files, patterns or ADRs. Read a file only when the brief would be ambiguous without it. Read `.claude/skills/write-code/SKILL.md` for its Check and Commit sections, which you follow.

**For each step, in order:**

1. **Write the brief** to `scratchpad/agent-tasks/<feature>-NN-step-K.md`. Read `.claude/skills/to-agent-task/SKILL.md` for its "Write the brief" rules and "Task file template", and follow them; don't copy the template from memory. One brief per step, so that each step is checked and committed before the next one is briefed.
2. **Spawn the subagent** with the Agent tool: `subagent_type: "general-purpose"`, `model: "sonnet"`, no worktree isolation (the work has to land on this branch), and a prompt like "Do the task in `scratchpad/agent-tasks/<file>.md`. End with the report's path and a one-line status." Wait for it to finish. Run one subagent at a time: in the same working tree they would edit each other's files and run each other's checks.
3. **Check its work** as in section 9, then tick and commit it as in section 4.
4. **If it falls short,** send it back with SendMessage (it keeps its context, so a new brief isn't needed), giving the failing output or the gap between the diff and the step. After about two rounds without progress, stop and report.
5. **If it stopped with a question:**
   - **A small deviation within the step's goal,** or something the plan or this conversation already answers: answer it with SendMessage, and mention it in the report.
   - **Anything that changes the plan:** stop and ask the developer. Once they've answered, continue the same subagent with SendMessage.

## 9. Checking work done by others

Use this for orchestrated subagents, for an agent given a `/to-agent-task` brief, and for a step the developer did by hand. Check the work rather than trusting it.

- **An agent's report** is next to its brief, as `….report.md`. Read it first. Treat it as the agent's claim, not as proof.
- **For each step done:** look at the diff against the step's goal and Files, and run the checks in `write-code`'s Check section yourself. Report any gap between the diff and the step.
- **Pattern doc edits** (on a step with Establishes) must only fill gaps and the exemplar. If one changes what an agreed rule says, that changes the plan: stop and ask.
- **Suggested notes** go into the plan's Notes only once you've checked them against the diff.
- **Questions and stopped steps** go to the developer.

Then tick and commit. An implementer never commits, so that nothing unchecked reaches the history. A brief that covered several steps becomes one commit, because their changes can't be separated reliably. Changes the developer made by hand and already committed only need the tick.

## 10. Wrap up

When every box is `[x]`, get the branch ready for review:

1. **Check the exemplars.** For each step with **Establishes**, the pattern's Exemplar section should name code that still exists and still shows the pattern. If a later step moved it, or it still says "None yet", fix it (the `pattern` skill describes the section) and commit.
2. **List the open follow-ups:** the `Possible pattern:` and `Follow-up:` lines in Notes that don't have a `→` yet, and anything in Planning decisions that looks like an ADR and has none. Give the command for each:
   - `/to-adr <decision>`
   - `/to-pattern make <file> a pattern`
   - `/to-tickets <feature>`
   - `/to-idea <what>`
   - an open question: `/grill-me-with-docs <question>`, which settles it or adds it to the spec
3. **Suggest running them now, in this session,** which still has the context, so that what they write is reviewed with the code. Each one adds `→ [link]` to its line in Notes. When the developer drops one, add `→ dropped: <why>` yourself and commit it, so the reviewer can see that nothing was lost.
4. **Then suggest `/review-ticket`, in a fresh session.** A session that wrote the code, or watched it being written, is a poor judge of it.

## 11. Report

At the end of the run, one line per step, then details **only where there is something to say**:

```
**tournament-seeding 02:** 4 of 5 steps done

1. ✅ a1b2c3d Extract round scoring (subagent)
2. ✅ d4e5f6a Score a draw as half a point to each player (this session)
3. [~] b7c8d9e Show draws in the standings (subagent)
4. ⛔ Document draw scoring: stopped
5. Acceptance criteria: not started

**Stopped on step 4:** {why, the relevant output, and what you need from the developer}

**Pending checks:** run these, and I'll tick the steps they cover
- `{command}` (step 3)

**Deviations:** step 2 also changes `round-store.ts`, because …
**Tests not seen to fail:** step 3's two tests
**Notes added:** one, under step 2
```

The details worth giving are deviations, pattern doc edits, broad searches, tests not seen to fail, pending checks, notes and follow-ups added, questions you answered for a subagent, and suggested tests. Never push; the developer does that during `/finish-ticket`.
