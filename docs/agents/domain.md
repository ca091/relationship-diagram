# Domain Documentation

This repository uses a single domain context.

## Before exploring

Read these resources before changing graph contracts, content lifecycle or terminology:

- `CONTEXT.md` at the repository root.
- `docs/adr/0001-skill-driven-content-production.md` for the content production boundary.
- `.agents/skills/work-graph-data/references/snapshot-contract.md` when changing private snapshot data.
- `app/features/graph/work-snapshot.schema.ts` and `app/features/graph/graph.schema.ts` as executable contract authorities.

Documentation describes intent; current Zod schemas decide what the application accepts. If prose and executable contracts disagree, stop and reconcile them rather than silently choosing one.

## Layout

```text
/
├── CONTEXT.md
├── docs/
│   └── adr/
├── .agents/skills/work-graph-data/
├── app/
├── server/
└── tests/
```

`CONTEXT.md` defines shared vocabulary and boundaries. `docs/adr/` records accepted architectural decisions. The repository Skill owns research and synthesis policy; the application schemas own private and public data validation.

## Use the glossary vocabulary

When issue titles, specifications, hypotheses, tests, or refactoring proposals name a domain concept, use the term defined in `CONTEXT.md`.

If a required concept is missing, first check whether the project already uses another term. Record genuine terminology gaps in `CONTEXT.md` and update affected schemas/tests in the same change when behavior changes.

## Flag ADR conflicts

If proposed work contradicts an existing ADR, surface the conflict explicitly instead of silently overriding it:

> Contradicts ADR-0001 — worth reopening because…
