# Domain Docs

This repository uses a single domain context.

## Before exploring

Read these resources when they exist:

- `CONTEXT.md` at the repository root.
- Relevant ADRs under `docs/adr/`.

If a file or directory does not exist, proceed silently. Domain-modeling skills create them lazily when terminology or architectural decisions are resolved.

## Layout

```text
/
├── CONTEXT.md
├── docs/
│   └── adr/
├── app/
├── server/
└── tests/
```

`CONTEXT.md` defines the shared domain vocabulary and boundaries. `docs/adr/` records architectural decisions that affect the application, content service, persistence model, public graph, or rendering pipeline.

## Use the glossary vocabulary

When issue titles, specifications, hypotheses, tests, or refactoring proposals name a domain concept, use the term defined in `CONTEXT.md`.

If the required concept is missing, reconsider whether the project already uses another term. Record genuine terminology gaps for domain modeling.

## Flag ADR conflicts

If proposed work contradicts an existing ADR, surface the conflict explicitly instead of silently overriding it:

> Contradicts ADR-0007 — worth reopening because…
