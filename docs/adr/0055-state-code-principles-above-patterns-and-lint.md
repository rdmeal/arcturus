---
type: adr
status: accepted
date: 2026-12-06
summary: The code principles guide states what we value in all code and why, naming the pattern or lint rule that carries out each principle where one does, and every pattern links back to its principles, so the layers link instead of repeating each other and agents that copy a pattern copy the links too.
tags: [docs, tooling]
---

# State code principles above patterns and lint

## Context

The `review-ticket` skill judges maintainability against the patterns, `.claude/rules/` and a guide of general code principles, `docs/develop/code-principles.md`. It cites which one, and a point that rests only on taste is at most Small. Writing code and reviewing it should use the same principles, so the guide is linked from `.claude/rules/code.md` as well, which loads for TypeScript, SQL and CI workflow files.

Much of what a code principles guide would say is already carried out elsewhere. As of December 2026, Oxlint enforces negated conditions, exhaustive `switch` on unions, nesting depth and magic numbers (see [Lint with Oxlint's strict categories, plus named picks](./0047-lint-with-strict-categories-and-named-picks.md)). The formatter owns layout, and each pattern says how one kind of code is written. Restating those rules in the guide would break [Give every documented fact one home](./0027-give-every-documented-fact-one-home.md).

Leaving them out has its own cost. A guide that covers only what nothing else enforces gives readers a scattered picture, and the lint picks and patterns have no stated principle behind them to point back to. Coding agents such as Claude also follow patterns closely and copy their shape, so whatever links a pattern carries spread to every pattern written after it.

## Decision

We will treat code principles, patterns and lint as three layers that link to each other:

- **The code principles guide** states what we value in all code and why. Each principle applies to any kind of code and is something a reviewer can point at a line breaking. Where something carries it out, it names it: "Enforced by" a lint rule, or "See" a pattern or ADR. A principle with neither is judged in review.
- **Patterns** say how one kind of code is written. Each pattern links, in its Related section, to the principles it carries out. Every existing pattern gets those links now, and the `pattern` skill's format asks for them, so new patterns keep the convention.
- **Lint and the compiler** enforce what can be checked mechanically. A lint rule's reason stays next to it in `vite.config.ts`. The guide mentions a lint rule only when it carries out a principle, never a pick made only for consistency, such as `one-var` or `catch-error-name`.

A review cites the most specific source: a pattern rule when one covers the line, a principle when no pattern does, and never a lint rule, since `review-ticket` skips what lint catches.

## Consequences

- One fact still has one home: the principle and its reason live in the guide, a pattern's rules are the how for its kind of code, and a lint rule's reason is that rule's own. The "Enforced by" and "See" lines are links, as [Give every documented fact one home](./0027-give-every-documented-fact-one-home.md) allows.
- A reader sees every principle in one place, with a route down to how each one is carried out.
- New lint picks and patterns have a principle to point to, and a gap shows when one doesn't fit any.
- The guide's "Enforced by" lines can go stale when a lint rule is removed or renamed. Each is one line, found by searching the guide for the rule's name.
- Every pattern change now also means checking its principle links, and the sweep touches every existing pattern once.
- When a principle can be checked mechanically, it becomes a lint pick rather than prose. Oxlint's `eslint/max-params` is added this way, for "few parameters".

## Alternatives considered

- **A guide that fills only the gaps:** leave out everything lint, the formatter or a pattern already enforces, and link `docs/develop/linting.md` once. It avoids any chance of drift, but it scatters the picture, and patterns and lint picks have no principle to link back to.
- **A conventional style guide that mixes levels,** in the manner of Google's or Airbnb's, with formatting, library usage and principles side by side. It duplicates the formatter, lint and the patterns, and buries the principles among rules a tool already checks.
- **Linking principles from patterns as each pattern is next edited:** cheaper now, but most patterns would go a long time without the links, and new patterns copied from them would miss the convention.
