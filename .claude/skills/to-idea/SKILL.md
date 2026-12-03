---
name: to-idea
description: Capture an idea — a follow-up worth remembering that needs something settled before it can be a spec or a ticket — as a short file in specs/ideas/, from what the conversation already knows, without grilling. Also drops an idea. Use when the developer asks to note, park or keep something as an idea, in any words ("make that an idea", "park this for later"), including during /implement, /review-ticket or /address-review, but never to file ideas the developer didn't ask for.
argument-hint: "[what the idea is] | drop <idea> <why>"
---

# To Idea

Write down an **idea**: a follow-up worth remembering that can't be a spec or a ticket yet, because something about it still has to be settled. Capturing it should be cheap, so this is a write-up of what the conversation already knows, not an interview. Shaping it comes later, with `/grill-me-with-docs <idea>`.

**An idea has no status.** If its file exists, it's open. Once it's shaped into a spec, tickets or an ADR, the skill that writes those deletes it; if it's dropped, this skill deletes it. Git keeps the history.

## Is it an idea?

Check where the follow-up belongs before writing it:

| The follow-up                                            | Goes to                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------ |
| The current ticket isn't right without it                | a change to the plan, or a review ruling: not this skill     |
| The feature can't be finished without settling it        | the spec's **Open questions**, through `/grill-me-with-docs` |
| Its intent and acceptance criteria are clear             | a ticket, through `/to-tickets`                              |
| Worth remembering, but something has to be settled first | **an idea**                                                  |
| Not worth doing                                          | nowhere                                                      |

If it looks like another row, say so and suggest that instead. The developer decides.

## 1. Gather it

What the user asked for: $ARGUMENTS

- **`drop <idea> <why>`:** see "Dropping an idea".
- **A description:** that idea, with what the conversation knows about it.
- **Nothing:** the follow-up just discussed in this conversation. If there isn't an obvious one, ask what to capture.

Take what's already known: the problem, why it matters, the options and pitfalls raised so far, what needs settling, and where it came from. Read a file only to get a fact right, such as an ADR to link. Don't research or grill: an idea that's half-formed is meant to be.

## 2. Check what already covers it

- the `summary` lines of `specs/ideas/*.md`;
- the **Open questions** of the spec it relates to, if any;
- the `ready` tickets in `specs/active/*/tickets/`, by title.

If something already covers it, add to that instead (an idea can be updated in place), or say that it's covered. Ask if it isn't clear.

## 3. Write it

Show the path and summary, then write `specs/ideas/<slug>.md`, with a short kebab-case slug:

```md
---
type: idea
summary: One sentence: what might be done, and why it matters.
scopes: [arcturus]
raised-in: service-foundation 08
---

# {Title, as what would be true once it's done}

## The problem

{What goes wrong or is missing, and when. Why it matters.}

## What we know

- {Options raised so far, with what each costs.}
- {Pitfalls and constraints.}
- {Links to the ADRs, tickets or code it builds on.}

## What needs settling

- {The questions that stop it being a spec or a ticket today.}
```

- **`summary`** is what other skills read to find it, so make it specific.
- **`scopes`** are context-map IDs (`docs/CONTEXT-MAP.md`).
- **`raised-in`** is `<feature> NN` for the ticket whose work raised it, or a few words (`review of branch adr/zod-only`, `discussion of tournament seeding`) otherwise. `finish-ticket` lists a feature's ideas from it.
- **Links** are relative, and only to committed files. Never link `scratchpad/`.
- **Keep it short.** A section with nothing to say gets a line saying so.

## 4. Link back, commit and report

- **If it came from a line in a plan's Notes** (`Follow-up: …` from `/implement` or `/address-review`), append `→ [idea](<relative link>)` to that line.
- **Offer to commit** the idea and the Notes line, as `docs: add idea <slug>`. Commit only when the developer says so, staging the files by path, and never push. On `main`, which only takes pull requests, offer to create a branch first, `idea/<slug>`.
- **Report** the path, and that `/grill-me-with-docs <slug>` shapes it when the time comes.

## Dropping an idea

`drop <idea> <why>`: find the idea by slug or summary, and confirm it's the right one. Then delete the file, and offer to commit it as `docs: drop idea <slug>`, with the reason in the commit body, because the commit is where the reason lives once the file is gone. If the reason is a real decision that someone could revisit, suggest an ADR instead.
