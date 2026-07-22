# Development Status

Updated: 2026-07-22

## Current Milestone

The public relationship graph and the JSON-based linear V1/V2 administration workflow are complete. A single administrator can create a work, preview and atomically commit a bounded target snapshot, validate and publish V1, clone the full published snapshot into V2, inspect server-owned Diff/history, publish V2, and reopen V1 as immutable history. Draft metadata remains private until the publish transaction moves the public pointer.

## Capability Matrix

| Area | Status | Delivered |
| --- | --- | --- |
| Public catalogue and graph | Complete | Published snapshots, spoiler-safe projection, entity details, ETags, semantic list, responsive graph |
| Graph contract and rendering | Complete | `WorkGraphDTO` v2, faction/free saved layouts, lazy Cytoscape loading, failure recovery |
| Engineering quality gates | Complete | ESLint, typecheck, Vitest, production build, PostgreSQL-backed Playwright CI |
| Administrator foundation | Complete | Better Auth, disabled public sign-up, single-admin bootstrap, session role, server guard |
| Login protection | Complete | Trusted-proxy-aware IP handling, HMAC rate-limit keys, atomic fixed-window buckets, responsive login page |
| Revision and JSON import services | Complete | Bounded parsing, normalization, SHA-256 preview, optimistic commit, structured validation, atomic publish |
| Linear V1/V2 lifecycle | Complete | Full snapshot clone, one active revision, immutable history, server Diff, atomic public pointer |
| Admin JSON workspace | Complete | Catalogue, creation, import preview, publish checklist, version ledger, read-only history |
| Focused form/layout editors | Planned | Per-entity forms, evidence editor, visual dual-layout editor, dirty-navigation protection |
| AI content pipeline | Not started | Must reuse the delivered draft, validation, evidence, and publish services |

## Verification Baseline

The current local `main` baseline passes:

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test` — 28 files, 190 tests
- `pnpm build`
- `pnpm test:e2e` — 10 passed, 2 skipped (the database-mutating V1→V2 scenario runs once on desktop)

## Next Iteration

Implement the focused editor slice in the [Multi-Version Content Closure plan](superpowers/plans/2026-07-21-multiversion-content-closure-plan.md): work metadata, faction, character, relationship, source/evidence and dual-layout editors with `contentVersion` protection. The existing JSON workflow remains the authoritative bulk-edit and recovery path.

## Known Follow-ups

- Rate-limit cleanup currently runs on each sign-in attempt; this is acceptable for one administrator but can move to scheduled or sampled maintenance if protected endpoints expand.
- Public graph responses allow 60-second client caching; clients already use revision ETags, but administrative smoke checks should wait for publish completion before asserting the new version.
- The current workspace edits complete JSON snapshots; granular forms and drag-to-position layout editing are the main remaining non-AI product gap.
