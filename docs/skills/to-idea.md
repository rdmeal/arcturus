---
type: skill-guide
---

# to-idea

Writes down an **idea**: a follow-up worth remembering that can't be a spec or a ticket yet, because something about it still has to be settled. Ideas live in `specs/ideas/`, one short file each, committed so they arrive in the pull request that raised them.

Capturing an idea is cheap. Claude writes what the conversation already knows, without asking you questions. Shaping it comes later, with [grill-me-with-docs](./grill-me-with-docs.md).

## When to use it

When something comes up that's worth not forgetting, but isn't ready to be built, often during [implement](./implement.md), [review-ticket](./review-ticket.md) or [address-review](./address-review.md). Claude can start it itself when you ask for an idea in any words, such as "park that as an idea".

It isn't the right home for everything:

| The follow-up                                            | Goes to                                                  |
| -------------------------------------------------------- | -------------------------------------------------------- |
| The current ticket isn't right without it                | a change to the plan, or a review ruling                 |
| The feature can't be finished without settling it        | the spec's open questions, through `/grill-me-with-docs` |
| Its intent and acceptance criteria are clear             | a ticket, through [to-tickets](./to-tickets.md)          |
| Worth remembering, but something has to be settled first | **an idea**                                              |

Claude says so if a follow-up looks like it belongs elsewhere.

## How to use it

| You type                                | Claude                                                   |
| --------------------------------------- | -------------------------------------------------------- |
| `/to-idea`                              | captures the follow-up just discussed                    |
| `/to-idea recover jobs left by a crash` | captures that, with what the conversation knows about it |
| `/to-idea drop <idea> <why>`            | deletes the idea, with the reason in the commit          |

Before writing, Claude checks the existing ideas, the spec's open questions and the tickets not yet started. If one already covers it, Claude adds to that instead.

## What you get

`specs/ideas/<slug>.md`, with a one-line summary, the scopes it touches, where it was raised (a feature and ticket, or a few words), and three short sections: the problem, what we know so far (options, pitfalls, links), and what needs settling.

If the idea came from a follow-up in a plan's Notes, that line links to it. Claude offers to commit, and commits only when you say so. On `main`, it offers to create a branch first.

## What happens to it

An idea has no status: while its file exists, it's open.

- **Shaping it:** `/grill-me-with-docs <idea>` works it through. Then [to-spec](./to-spec.md), [to-tickets](./to-tickets.md) or [to-adr](./to-adr.md) writes it up, and deletes the idea once it's fully covered, or trims it to what's left.
- **Dropping it:** `/to-idea drop`. The reason goes in the commit.
- **Finding it again:** `to-spec` and `to-tickets` flag ideas that overlap with new work, and [finish-ticket](./finish-ticket.md) lists a feature's ideas when the feature is finished.
