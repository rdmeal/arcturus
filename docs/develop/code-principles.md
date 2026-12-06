---
type: guide
---

# Code principles

What we value in all code in this repository, and why: TypeScript, tests included, SQL migrations, CI workflows and scripts. They apply whatever kind of code you're writing, except that a principle naming a TypeScript feature or a lint rule is about TypeScript code. When you write or review a change, check it against these principles.

The principles are the top layer of three (see [State code principles above patterns and lint](../adr/0055-state-code-principles-above-patterns-and-lint.md)):

- **This guide** says what we value and why.
- **[Patterns](../patterns/)** say how one kind of code is written, and carry out these principles for it.
- **[Lint](./linting.md)** and the compiler enforce what a tool can check.

Each principle names what carries it out. "Enforced by" names a lint rule, and "See" names a pattern or an ADR. A principle with neither is judged in review.

A review cites the most specific source that a line breaks: a pattern rule when one covers it, otherwise one of these principles, as "Code principles rule 9". Review doesn't cite lint rules, because lint already reports them.

What isn't here: formatting (the formatter owns it), how a kind of code is written (the patterns), decisions and their trade-offs (the [ADRs](../adr/)), and how changes reach `main` ([Pull requests](./pull-requests.md)).

## General

1. **Keep it simple.** Write the simplest code that does today's job, and add an abstraction only when a second real case needs it. Every layer costs every later reader. See [Vertical slices](../patterns/vertical-slice.md) rules 14 and 16.
2. **Find the root cause.** Fix what causes a bug, not where it shows. Never make a failing test or a lint error go away by silencing it. A symptom fixed in one place comes back in another. See [Disable comments](./linting.md#disable-comments).
3. **Be consistent.** Do it the way the codebase already does, so a reader learns one way. If you think the existing way is wrong, change it everywhere or make it an idea, rather than starting a second way in one place.
4. **Prefer explicit to clever.** No metaprogramming, computed property names or type tricks when plain code does the job. Plain code is quicker to read and easier to change.
5. **Change only what the work needs.** Improve the code you're already changing. Anything else you notice becomes an idea, with [`/to-idea`](../skills/to-idea.md), rather than part of the diff. A change that wanders is harder to review and to revert.

## Design

6. **Keep domain logic pure, and do I/O at the edges.** Game rules and other domain decisions are functions of their inputs, time included. Handlers do the reading, writing and calling around them. Pure logic can be unit-tested and reused without a database. See [Test services mostly through their API](../adr/0032-test-services-through-their-api.md) and [Database transactions](../patterns/database-transaction.md) rules 10 and 11.
7. **Compose functions, and model variants as discriminated unions.** Don't build class hierarchies. Handle a union with an exhaustive `switch` or a lookup object, so adding a variant breaks every place that must handle it. `Error` subclasses are the exception, because the error handler matches them with `instanceof` (see [Error handling](../patterns/error-handling.md)). Enforced by `typescript/switch-exhaustiveness-check`.
8. **Parse at the boundary.** Turn input into typed data with zod where it enters, and pass the parsed type inward. Code past the boundary trusts the type and doesn't check again. See [Use zod as the only schema library](../adr/0010-use-zod-as-the-only-schema-library.md).
9. **Make illegal states unrepresentable.** Model the states a thing can be in as a union of shapes, rather than optional fields and flags that must agree, so the compiler rejects a state that can't happen:

   ```ts
   // Not this: a finished match with no winner may be a draw or a bug, and a match still playing can have a winner.
   interface Match {
     finished: boolean;
     winnerId?: string;
   }

   // This:
   type Match = { status: "playing" } | { status: "won"; winnerId: string } | { status: "drawn" };
   ```

10. **Prefer immutable data.** Use `const` and `readonly`, and build a new value rather than changing shared state. Data that can't change under you is easier to follow.
11. **Configuration enters at the top.** It's loaded once and passed down as values. Nothing below the entry point reads the environment or a config file, so code can be tested without either. See [Service composition root](../patterns/service-composition-root.md).
12. **Don't over-configure.** Add a setting only when an operator needs to change it. Otherwise, use a named constant. Every setting is a code path that someone has to test and document.

## Functions

13. **Do one thing.** If its name needs "and", split it. The same holds for a React component: one with many props, or props that only make sense together, usually wants splitting, or composing with `children`.
14. **Keep functions small.** Lint doesn't measure length, so review judges it. A function too long to take in at once usually does more than one thing.
15. **Take few parameters.** At most three. Past that, take one options object, so every argument is named at the call site. Enforced by `eslint/max-params`.
16. **No flag arguments.** A positional boolean (`save(match, true)`) can't be read at the call site. A boolean that selects between two behaviours means the function does two things. Write two functions or components instead. When a choice has more than two values, or several booleans exclude each other, use a union-typed option or prop. A named boolean that tweaks one behaviour is fine:

    ```ts
    save(match, true); // no: what does `true` mean?
    save(match, { dryRun: true }); // fine: named, and it tweaks one behaviour
    ```

    In React, named boolean props such as `<Button disabled loading>` are fine. Looks that exclude each other are one union prop, like Mantine's `<Button variant="filled">`, not `<Button primary>` beside `<Button secondary>`.

17. **No hidden side effects.** A function does what its name says, and nothing else: a `get` doesn't write, and a `validate` doesn't save. A reader shouldn't have to open a function to learn what it changes.
18. **Don't mutate arguments.** Return a new value instead. A caller doesn't expect what it passed in to change.

## Names

19. **Name things for the reader, in the glossary's words.** A name says what something is, in the terms of the [glossary](../GLOSSARY.md) and its scope's glossary. One concept has one word everywhere. See [Observability](../patterns/observability.md) rule 8 and [Vertical slices](../patterns/vertical-slice.md) rules 1 and 2.
20. **Make distinctions meaningful.** Two names differ in what they mean, not by a number or a noise word (`data`, `info`, `match2`).
21. **Use searchable names.** A name you can grep for. A single letter is fine only in a tiny scope, such as a short callback.
22. **No encodings.** No type prefixes or suffixes (`IPlayer`, `strName`, `matchArray`). The type system already says what type a thing is.

## Readability

23. **Name intermediate values.** Give a complicated expression a name that says what it means, rather than leaving the reader to work it out.
24. **Encapsulate boundary conditions.** Put the `+ 1`, `- 1` and edge checks in one named place (`const lastRound = rounds.length - 1`), not scattered through the code.
25. **Avoid logical dependency.** A function doesn't rely on something its caller happens to guarantee, such as a list being sorted, unless its types say so. An unstated assumption breaks when a new caller doesn't know about it.
26. **Declare variables close to their use.** A reader shouldn't have to remember a value for many lines before it matters.
27. **Write conditions positively.** `if (isFinished)` rather than `if (!isPlaying)`, and the positive branch first, so the reader doesn't have to invert anything in their head. Lint catches a negated condition that has an `else`, and a negated ternary, with `eslint/no-negated-condition` and `unicorn/no-negated-condition`. Review judges the rest, such as a negated early return.
28. **Keep nesting shallow.** Return early rather than wrapping the rest of a function in a branch. Enforced by `eslint/max-depth`, `eslint/no-else-return` and `eslint/no-lonely-if`.
29. **Explain in code, and comment only the why.** Rename or extract before writing a comment. Keep comments for what the code can't say. See [the TypeScript rule's comments section](../../.claude/rules/typescript.md#comments).

## Tests

30. **Test behaviour, not implementation.** Assert what a client of the code can see, so a refactor that keeps the behaviour keeps the tests passing. See [Test services mostly through their API](../adr/0032-test-services-through-their-api.md) and [Service API tests](../patterns/service-api-test.md).
31. **One behaviour per test.** A test checks one behaviour, with as many assertions as that behaviour needs, so a failure says which behaviour broke.
32. **A test shows only the values it depends on.** Everything else comes from defaults, so a reader sees what the test is about. See [Service test data factories](../patterns/service-test-data.md).

## Code smells

Words for what's wrong with a design, for use in review:

- **Rigidity:** a small change forces changes in many other places.
- **Fragility:** a change in one place breaks something unrelated.
- **Needless complexity:** more abstraction or generality than the work needs (rules 1 and 12).
- **Needless repetition:** the same logic in several places, which drift apart when one is changed.
- **Opacity:** code that is hard to understand on reading (rules 19 to 29).
