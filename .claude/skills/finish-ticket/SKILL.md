---
name: finish-ticket
description: Close off a reviewed ticket — check its review is settled, set the ticket (and spec) to done, archive a finished feature, commit, show the PR title and body for approval while the developer pushes, open or update the PR on GitHub, then watch CI and propose fixes for any failure.
disable-model-invocation: true
argument-hint: "[plan path | feature NN]"
---

# Finish Ticket

Close off a ticket that has been built with `/implement` and reviewed with `/review-ticket` and `/address-review`. This is a **mechanical gate, not a review**: the review has judged the work, and CI checks it in full. What's left is to set the statuses, open the pull request, and see CI through.

**Keep it cheap.** The plan, its Notes, the review file and the commits already say what changed. Don't read the full diff.

**Safe to rerun.** A run may stop on a failing check, or the developer may come back later. On every run, skip what's already done (a ticket already `done`, a folder already archived, a PR already open), and carry on from there.

## 1. Find the plan

What the user asked for: $ARGUMENTS

- **A plan path, or a feature and number** (`tournament-seeding 02`): that plan, in `specs/active/<feature>/plans/`, or in `specs/archive/<feature>/plans/` if an earlier run already archived it.
- **Nothing:** the plan discussed in this conversation, if there is one. Otherwise, the one for the current branch, `ticket/<feature>-NN-<slug>`. If neither works, ask.

## 2. The gate

- **The branch** must be the plan's branch. If it isn't, stop and say so.
- **Uncommitted changes:** stop and ask, because they wouldn't be in the pull request. The exception is this skill's own changes from an earlier run (statuses, an archive move, link fixes), which you carry on with.
- **The review,** in `scratchpad/reviews/<feature>-NN.md`:
  - **Findings in its last round without a Ruling, or ruled to be fixed without an Outcome:** stop, and suggest `/address-review`.
  - **No review file:** warn, and ask whether to go on without a review.
  - **The last verdict was Fix first, or commits were made after the last round:** warn, and ask whether to go on or run another `/review-ticket` round first. A fix is worth a review of its own.
- **`main` has moved on** (`git log HEAD..origin/main --oneline` isn't empty): mention it, so the developer can rebase or merge before pushing. Don't do either yourself.

Whether the plan is complete is the review's job, so don't check it again here.

## 3. Statuses and archive

1. **The ticket:** set `status: done`. Change nothing else in it.
2. **Is it the feature's last ticket?** Other tickets may have been merged to `main` since this branch was made, so this branch's copies of them can be out of date. Read their statuses from `main`: fetch it (`git fetch origin main`, or ask the developer to if you can't), then `git show origin/main:<path>`. It's the last ticket when every other ticket in the feature is `done` or `cancelled`.
3. **If it's the last ticket:**
   - set the spec (if there is one) to `status: done`;
   - move the folder: `git mv specs/active/<feature> specs/archive/<feature>`;
   - search for links to `specs/active/<feature>` across the repo, and fix them;
   - list the ideas in `specs/ideas/` that this feature raised, for the report. A finished feature is a good moment to decide which to shape next.

   A feature without a spec is archived the same way when all its tickets are done.

4. **Commit** these changes, staging them by path: `chore: finish ticket <feature> NN`. They're mechanical, and the developer approves them with the pull request, so don't ask first.

## 4. Draft the pull request

Read the ticket, the plan (Steps, Notes), the review file's Outcomes and `git log origin/main..HEAD --oneline`. Not the full diff.

**Title:** a Conventional Commit, following `docs/develop/pull-requests.md`, e.g. `feat: score a draw as half a point (tournament-seeding 02)`.

**Body:**

```md
## Summary

{The ticket's intent in two or three sentences: what now works that didn't.}

Ticket: [{feature} NN: {ticket title}]({link}) · Plan: [plan]({link})

## Changes

- {each plan step's title, in order}

From review:

- {one line per fix, from the review file's Outcomes}

## Deviations from the plan

{From Notes: what changed from the plan, and why. "None" if nothing did.}
```

- **Nothing else goes in.** Checks are in CI, the acceptance criteria are in the linked ticket, and follow-ups are in the plan's Notes.
- **Leave out "From review"** when there was no review or nothing was fixed.
- **Links are commit permalinks:** `https://github.com/<owner>/<repo>/blob/<commit>/<path>`, with the owner and repo from `git remote get-url origin`, the full hash of `HEAD` (the commit from step 3), and the final path, under `specs/archive/` if the feature was archived. Relative links don't work in a pull request's description. Links to a branch break once it's deleted after merging, while a pull request's commits stay on GitHub.

## 5. Approval and push, in one stop

Show the title and body, and ask the developer, all in one message:

1. to approve them, or say what to change;
2. whether the pull request is **ready for review** (the default) or a **draft**;
3. to push the branch.

If they ask for changes, show the new version and wait for their approval again. Never push yourself.

## 6. Open the pull request

Once the developer says they've pushed:

1. **Check the push:** `git status -sb` shows the branch tracking its remote, and not ahead of it.
2. **Open or update it,** with whatever GitHub tool this session has. If the branch already has a pull request, update its title and body rather than opening another. Otherwise open one against `main`, as a draft if asked.
3. **If no tool can reach GitHub,** give the developer the title and body to paste, and the base branch.

Show the pull request's URL.

## 7. Watch CI

Wait for the pull request's checks to finish: look every couple of minutes, for up to about half an hour, without filling the conversation while you wait. If this session can't read CI, ask the developer to say when it's done, and what failed.

- **Everything passes:** go to the report.
- **A check fails:** read the failed job's logs, and explain the cause in a few lines, with the key lines of output.
  - **Caused by this branch:** propose a fix. Once the developer agrees, call the Skill tool with `write-code` and make it as a new commit. Ask the developer to push, then update the body (the links' commit, and anything the fix changes, such as a deviation) and watch CI again.
  - **Not caused by this branch** (a flaky test, a problem on `main`, an outage): report it and suggest what to do, such as re-running the job. Don't change the code.
- **Still running after half an hour:** say so, and suggest running `/finish-ticket` again later, which carries on from here.

## 8. Report

- The status changes, and the archive move if there was one.
- The pull request's URL, and the CI result.
- The ideas a finished feature raised, if it was archived.
- Next: the developer reviews and merges the pull request.
