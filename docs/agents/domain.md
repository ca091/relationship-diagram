# Domain Documentation

This repository uses a single domain context.

## Before exploring

Read these resources before changing graph contracts, content lifecycle or terminology:

- `CONTEXT.md` at the repository root.
- `docs/adr/0001-skill-driven-content-production.md` for the content production boundary.
- `.agents/skills/work-graph-data/references/snapshot-contract.md` when changing private snapshot data.
- `app/features/graph/work-snapshot.schema.ts` and `app/features/graph/graph.schema.ts` as executable contract authorities.
- `scripts/graph-data/portable-data.ts` when changing per-work import/export or derived Cytoscape data.

Documentation describes intent; current Zod schemas decide what the application accepts. If prose and executable contracts disagree, stop and reconcile them rather than silently choosing one.

## Ownership

`CONTEXT.md` defines shared vocabulary and boundaries. `docs/adr/` records accepted architectural decisions. The repository Skill owns research, synthesis and completeness policy. Zod schemas own accepted private and public contracts, server repositories own persistence/versioning, and graph feature modules own projection and renderer adaptation. See root `AGENTS.md` for the repository structure rather than duplicating it here.

Portable `snapshot.json` remains a private domain snapshot; `cytoscape.json` is disposable renderer output. A database backup, a Portable Work Export and a Snapshot Version are different concepts.

## Use the glossary vocabulary

When issue titles, specifications, hypotheses, tests, or refactoring proposals name a domain concept, use the term defined in `CONTEXT.md`.

If a required concept is missing, first check whether the project already uses another term. Record genuine terminology gaps in `CONTEXT.md` and update affected schemas/tests in the same change when behavior changes.

Keep Graph Selection distinct from the Character Focus Filter: selection is toggled by single-click interaction and survives detail-panel closure, while the focus filter changes the projected Graph View.

## Flag ADR conflicts

If proposed work contradicts an existing ADR, surface the conflict explicitly instead of silently overriding it:

> Contradicts ADR-0001 — worth reopening because…
