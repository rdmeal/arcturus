---
name: address-review
description: Settle a /review-ticket round with the developer — check each finding against the code, put it to them one at a time with a recommendation (fix, fix differently, reject or follow-up) that "yes" accepts, record each ruling in the review file, then make the agreed fixes as commits without the developer and record the outcomes.
disable-model-invocation: true
argument-hint: "[ticket path | feature NN | review file]"
---

# Address Review

Take the findings of a `/review-ticket` round to the developer **one at a time**, record their ruling on each, then make the agreed fixes and record what was done. The developer decides; your job is to make each decision quick and well informed, then carry it out.

**The reviewer can be wrong.** Check every finding against the code before you present it, and say plainly when you disagree. If you only passed findings on, the developer would be the only check.

## 1. Find the review

What the user asked for: $ARGUMENTS

- **A review file:** that file.
- **A ticket path, or a feature and number:** `scratchpad/reviews/<feature>-NN.md`.
- **Nothing:** the review file for the current branch, `scratchpad/reviews/<feature>-NN.md` on a `ticket/<feature>-NN-<slug>` branch, otherwise the newest `scratchpad/reviews/adhoc/*-<branch-slug>.md` (a `/` in the branch name becomes `-`). If there isn't one, suggest `/review-ticket`.

Then work out what's left:

- **Findings with no Ruling:** rule on them (sections 3 and 4), oldest round first.
- **Every finding ruled, but some agreed fixes have no Outcome:** go straight to section 5.
- **Nothing left:** say so, and suggest another `/review-ticket` round, or `/finish-ticket` if the last verdict was Ready.

The file belongs to the reviewer, apart from the **Ruling** and **Outcome** of each finding. Fill in only those.

## 2. Read

- **The review file:** the open round in full, and earlier rounds' rulings, so you don't recommend something the developer already turned down.
- **The plan,** if there is one, for its Context and Notes.
- **For each finding,** the code, test or doc it points at, and enough around it to judge it. Read more where it matters, without asking: a finding is only as good as its check.

## 3. Put each finding to the developer

Take **Must** and **Should** findings one at a time, in ID order. For each:

```
**R1.2 Must: Every 4xx ends a delivery for good**

**The review found:** a rate limit or a wrong setting makes the inbox answer 4xx, and today that drops the message without a retry.

**Checking it:** I agree. `deliverMessage` turns every 4xx into `delivery-rejected`, which completes the job. Only 409 and 422 mean the inbox will never accept it.

**I recommend: fix differently.** The client throws an error carrying the status, and the job ends only on 409 and 422; anything else retries. One commit, with a test for a status that ends the job and one that retries. The review's version would also change the job's log line, which isn't needed.
```

- **Checking it** is agree, partly agree or disagree, with the reason and where you looked.
- **The recommendation** is one of:
  - **fix**, as the review suggests;
  - **fix differently**, saying how;
  - **reject**, saying why;
  - **follow-up**: a `ticket`, an `idea` or an `open question` (see "Follow-ups" in the `implement` skill). Use this when the finding is real but outside this work.
- **Say how big the fix is:** a line, a commit, or several commits (section 6).
- **Word it so that "yes" accepts it.**
- **If your recommendation, or the developer's ruling, goes against an ADR or a pattern, say so once,** and name it. The developer still decides.

Then wait. The developer may agree, rule otherwise, or want to discuss it. Discuss for as long as they like, checking any fact you're unsure of. Once they've ruled, write the Ruling (section 4) and move on to the next finding.

**Small findings** come all together, after the others in their round, as one question with a recommendation for each:

```
**Small findings R1.6–R1.9:** I recommend fixing R1.6 and R1.8, rejecting R1.7 (the duplicate string is in two packages, and sharing it would widen the runtime's API), and R1.9 as an idea. Yes, or pick any to discuss.
```

## 4. Write each ruling straight away

As soon as the developer rules, write it under the finding, so an interrupted session loses nothing:

```md
**Ruling:** fix differently: only 409 and 422 end the job; everything else retries. Also log the status. (2026-12-03)
```

A line or two: the decision, how it differs from the suggested fix, anything the developer added in discussion, and for a rejection, why. A later review round respects the reason, so make it clear.

## 5. Make the agreed fixes

Once every finding in the round is ruled, show the list of work, grouped into commits:

```
1. fix: end a delivery only when the inbox refuses it (R1.2)
2. fix: log failed jobs without their payload (R1.1, R1.6)
3. → plan steps 10–11: R1.3 (section 6)
```

Each finding gets its own commit, unless a few are so closely related that their changes can't be separated. Then make them **without the developer**: call the Skill tool with `write-code`, and follow it for each commit. A ruled finding is agreed work; its Ruling is what was agreed. Put the IDs in the commit message, and stop only where `write-code` says to.

After each commit, write its **Outcome** (section 7). The review file itself is in `scratchpad/`, which isn't committed.

## 6. A fix too big for one commit

Plan it rather than squeezing it in:

- **With a plan:** add steps after the acceptance criteria, in the plan's format, each starting "Added after review R1.3". Any acceptance criterion whose proof the fix changes goes back to `[ ]`. Commit the plan, write the Outcome as `→ plan steps 10–11`, and tell the developer to run `/implement`, which can't be started from here.
- **Without a plan:** say so, and agree with the developer how to split it.

## 7. Outcomes, and the plan's Notes

Each Outcome says:

```md
**Outcome:** `a1b2c3d`: the client throws `InboxError` with the status; `deliverMessage` ends the job only on 409 and 422. Tests: "a delivery rejected with %i completes without retrying", "a delivery that fails with %i is retried and then delivered". Not seen to fail: both. Pending: `vp test services/example`.
```

- the commit, and what was done;
- anything that differs from the Ruling, and why;
- tests not seen to fail, and **pending** checks. Give the developer the commands at the end, and update the Outcome when they pass, as `implement` does with `[~]`;
- for a rejection or a follow-up, there is no Outcome to write unless a follow-up line was added.

**The plan's Notes:** add a dated line for anything that changes behaviour or a decision compared with the plan. The review file isn't committed, but Notes are, and the pull request's "Deviations from the plan" is written from them:

```md
- 2026-12-03: After review R1.2: only 409 and 422 end a delivery; every other failure retries.
```

**Follow-ups:** add a `Follow-up: <what> (<home>)` line to Notes, as `implement` does, and the Outcome says `→ Notes`. Commit the Notes with the fixes, or on their own.

**Without a plan,** there are no Notes: the Outcomes are the record, and follow-ups are only listed in the report.

## 8. Report

- Each finding with its ruling and outcome, a line each.
- Pending checks, as commands to run.
- The follow-ups, each with the command that writes it up (`/to-tickets`, `/to-idea`, `/grill-me-with-docs`), to run now in this session.
- Next: another `/review-ticket` round, in the review's session or a fresh one. Or `/finish-ticket`, if the last verdict was Ready and nothing was fixed since (a fix is worth a round of its own).

Never push; the developer does that during `/finish-ticket`.
