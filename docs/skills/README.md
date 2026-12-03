---
type: index
---

# Claude Skills

The Claude skills you can use in this repo. Type a skill's command in Claude Code to run it. For the setup Claude Code needs first, see [Working with Claude Code](../develop/claude-code.md).

| Skill                                         | Command                                       | Use it to…                                                                |
| --------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------- |
| [grill-me](./grill-me.md)                     | `/grill-me [subject]`                         | have a plan or design stress-tested, without writing docs                 |
| [grill-me-with-docs](./grill-me-with-docs.md) | `/grill-me-with-docs [topic or idea]`         | stress-test a design while writing glossary terms and recording decisions |
| [to-adr](./to-adr.md)                         | `/to-adr [decision or topic]`                 | turn settled decisions into ADRs                                          |
| [to-pattern](./to-pattern.md)                 | `/to-pattern [pattern, topic or file]`        | turn agreed coding patterns into pattern docs                             |
| [to-spec](./to-spec.md)                       | `/to-spec [feature or topic]`                 | write up a discussed feature as a spec                                    |
| [to-tickets](./to-tickets.md)                 | `/to-tickets [feature]`                       | break a spec or feature into tickets                                      |
| [to-idea](./to-idea.md)                       | `/to-idea [what] \| drop <idea> <why>`        | park a follow-up that needs settling before it can be built               |
| [plan-ticket](./plan-ticket.md)               | `/plan-ticket [ticket or feature]`            | plan a ticket with Claude, as a step-by-step plan file                    |
| [implement](./implement.md)                   | `/implement [plan] [--steps N] [--mode …]`    | build a planned ticket, committing each step                              |
| [review-ticket](./review-ticket.md)           | `/review-ticket [ticket] [focus …] [full]`    | have a fresh session review the branch adversarially                      |
| [address-review](./address-review.md)         | `/address-review [ticket or review file]`     | rule on each review finding, and have the agreed fixes made               |
| [finish-ticket](./finish-ticket.md)           | `/finish-ticket [ticket]`                     | mark a reviewed ticket done, open its PR and see CI through               |
| [to-agent-task](./to-agent-task.md)           | `/to-agent-task [plan] [step K \| steps K-M]` | hand plan steps to a cheaper model as a task brief                        |
| [handoff](./handoff.md)                       | `/handoff [what's next]`                      | stop a conversation and resume it later in a fresh session                |
| [pick-up](./pick-up.md)                       | `/pick-up [handoff or what it was about]`     | carry on from a handoff in a fresh session                                |
| [wait-what](./wait-what.md)                   | `/wait-what [the part you lost]`              | have Claude's last message re-pitched more simply                         |

## The usual flow

A feature goes through two stages: first the work is defined, then each ticket is built.

### 1. Define the work

1. **`/grill-me-with-docs <feature>`**: work the design through. Glossary terms are written as they're agreed; decisions go into a discussion record.
2. **`/to-adr <feature>`**: turn the decisions worth recording into ADRs.
3. **`/to-pattern <feature>`**: if the discussion agreed how a kind of code should be written, turn it into a pattern doc.
4. **`/to-spec <feature>`**: write up the feature as a spec, agreeing the boundary it's tested at.
5. **`/to-tickets <feature>`**: break the spec into tickets.

Each of these offers to commit what it wrote, and to create a branch first if you're on `main`. Pattern docs can go in with the spec and tickets, or with the first ticket that uses them.

### 2. Build each ticket

For each ticket that can start (its blockers are done):

1. **`/plan-ticket <feature> <NN>`**: plan the ticket with Claude. You get a branch, a step-by-step plan file, and the ticket marked in progress, committed once you're happy.
2. **`/implement`**: Claude asks once who should do the steps (itself, Sonnet subagents it checks, or a brief for another agent), then does every remaining step without you, checking, ticking and committing each. It stops at the first failure or decision. When the plan is complete, it lists the follow-ups noted along the way.
3. **The follow-ups:** run the `/to-adr`, `/to-pattern`, `/to-tickets` or `/to-idea` commands it suggests, in the same session, so that they're reviewed with the code.
4. **`/review-ticket`**, in a fresh session: an adversarial review of the branch, written to a review file in `scratchpad/reviews/`.
5. **`/address-review`**, back in the working session: rule on each finding, and Claude makes and commits the agreed fixes. Repeat steps 4 and 5 for as many rounds as you like.
6. **`/finish-ticket`**: Claude marks the ticket done (archiving the feature if it was the last ticket), shows you the PR while you push, opens it, and watches CI.

### Ideas

Something worth remembering that isn't ready to be built becomes an **idea** in `specs/ideas/`, with `/to-idea`. When its time comes, `/grill-me-with-docs <idea>` shapes it, and `/to-spec`, `/to-tickets` or `/to-adr` writes it up and deletes the idea.

### Shortcuts

- **Just want your thinking challenged?** `/grill-me` grills you without writing anything.
- **A decision, not a feature?** Stop after `/to-adr`.
- **A pattern, not a feature?** `/grill-me-with-docs`, then `/to-adr` and `/to-pattern`. Already have code that shows it? `/to-pattern make <file> a pattern`.
- **Small work?** Skip the spec and go straight to `/to-tickets`.
- **Want to look at each step?** `/implement --steps 1` does one step and stops.
- **A step to run somewhere else?** `/to-agent-task` writes a brief for any agent; `/implement` then checks the work, ticks and commits it.
- **Work without a ticket?** `/review-ticket` and `/address-review` work on any branch.
- **Stopping for now?** `/handoff` at any point writes what the conversation hasn't put on disk to a handoff file; `/pick-up` in a fresh session carries on from the latest one.
- **Lost the thread?** `/wait-what` at any point has Claude re-pitch its last message more simply.
