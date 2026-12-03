---
type: skill-guide
---

# finish-ticket

Closes off a ticket once it's built and reviewed. It checks the review is settled, marks the ticket done, archives the feature if this was its last ticket, and drafts the pull request for you to approve while you push. Then it opens the pull request on GitHub and watches CI, proposing a fix for anything that fails.

It's a final gate, not a review: [review-ticket](./review-ticket.md) has judged the work, and CI checks it in full.

## When to use it

When the last `/review-ticket` round's verdict is Ready and every finding is settled with [address-review](./address-review.md).

## How to use it

| You type                               | Claude finishes                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------ |
| `/finish-ticket`                       | the ticket in the conversation, or else the ticket for the current `ticket/…` branch |
| `/finish-ticket tournament-seeding 02` | that ticket                                                                          |

## What it does

1. **Checks:**
   - you're on the ticket's branch, with nothing uncommitted;
   - the review is settled. If findings are still open, it stops and suggests `/address-review`. If there's no review, or commits were made after the last round, it asks whether to go on;
   - whether `main` has moved on, which it mentions so you can rebase or merge first.
2. **Sets statuses:** the ticket becomes `done`. If every other ticket in the feature is done or cancelled on `main`, the spec becomes `done` too, the feature folder moves from `specs/active/` to `specs/archive/`, and links to the old folder are fixed. It commits these changes.
3. **Drafts the pull request:** a Conventional Commit title, and a body with three sections:
   - **Summary:** what now works, with links to the ticket and plan;
   - **Changes:** the plan's steps, and the fixes from review;
   - **Deviations from the plan:** from the plan's Notes.

   The links point at the files as of the branch's last commit, so they keep working after the branch is deleted.

4. **Asks you,** in one message, to approve the title and body, to choose ready for review or draft, and to push.

## Opening the pull request

Tell Claude when you've pushed. It checks the branch is up to date with GitHub, then opens the pull request, or updates it if the branch already has one. If it can't reach GitHub, it gives you the title and body to paste.

Then it watches CI for up to about half an hour. If a check fails because of this branch, it explains why and proposes a fix; once you agree, it commits the fix and asks you to push again. A failure the branch didn't cause, such as a flaky test, is reported and left alone.

## Running it again

It's safe to rerun, for example if CI was still running when it stopped. It skips anything already done and carries on.

If two tickets that are the last in their feature finish at the same time, each may see the other as unfinished, and the feature won't be archived. Move the folder to `specs/archive/` by hand if that happens.
