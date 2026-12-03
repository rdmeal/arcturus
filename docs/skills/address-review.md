---
type: skill-guide
---

# address-review

Settles a round of [review-ticket](./review-ticket.md) findings with you. Claude checks each finding against the code, then puts it to you with its own view and a recommendation. You rule on it, and the ruling goes straight into the review file. Once every finding is ruled, Claude makes the agreed fixes as commits, without you, and records what it did.

## When to use it

After each `/review-ticket` round, usually in the session where the work was done, because it has the most context. Then run `/review-ticket` again for another round, or `/finish-ticket` once you're done.

## How to use it

| You type                                  | Claude settles                   |
| ----------------------------------------- | -------------------------------- |
| `/address-review`                         | the review of the current branch |
| `/address-review tournament-seeding 02`   | that ticket's review             |
| `/address-review scratchpad/reviews/….md` | that review file                 |

If every finding is already ruled but some agreed fixes aren't done, it carries on with those.

## Ruling on findings

Findings that must or should be fixed come one at a time. For each, Claude tells you:

- what the review found, in plain words;
- what it found when it checked: whether it agrees, partly agrees or disagrees, and why;
- what it recommends, and how big the fix is:
  - **fix** as the review suggests;
  - **fix differently**;
  - **reject**, with the reason;
  - **follow-up**: a ticket, idea or open question, when the finding is real but outside this work.

Say **yes** to accept the recommendation, rule otherwise, or discuss it. If a ruling goes against an ADR or a pattern, Claude says so once. Small findings come together in one question, with a recommendation for each; say yes, or pick any to discuss.

Each ruling is written into the review file as soon as you make it, so stopping halfway loses nothing. A later review round won't raise a finding you rejected again unless it has new evidence.

## The fixes

Claude lists the agreed work as commits, then makes them following the same rules as [implement](./implement.md): tests first, checks before each commit, the finding's ID in the commit message, and nothing pushed. It stops only if a fix would go beyond what you agreed.

A fix too big for one commit becomes new steps at the end of the plan, and you run `/implement` for them.

## What you get

- An **Outcome** under each fixed finding: the commit, what was done, anything that differs from the ruling, tests not seen to fail, and checks for you to run.
- A dated line in the plan's Notes for anything that changes behaviour or a decision compared with the plan, so the pull request's deviations include it.
- Follow-ups noted in the plan, each with the command that writes it up.
