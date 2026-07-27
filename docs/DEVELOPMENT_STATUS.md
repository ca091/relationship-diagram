# Development Status

Audited against the repository on 2026-07-24.

## Summary

The Skill-driven content pipeline and public relationship-graph application are implemented. A repository Skill produces source-backed complete snapshots, the `graph:data` CLI validates and writes them through the protected content API, PostgreSQL stores immutable versions, and the public application projects the current snapshot into a spoiler-aware `WorkGraphDTO`.

The application builds, typechecks, and passes the complete Vitest suite. The Playwright results below are the latest recorded run and were not rerun during the 2026-07-24 Vitest dependency repair.

## Implemented Capabilities

| Area | Current implementation |
| --- | --- |
| Public catalogue | API-backed work list, title search, empty/error/retry states and links to `/works/:slug` |
| Graph workspace | Full-viewport graph layout with overlay command rail and route-safe back control |
| Spoiler boundary | Chapter/episode slider and number input, persisted progress, explicit full-view confirmation |
| Exploration | Character dropdown search, faction and relationship checkbox popovers, graph/list switch |
| Layout | Faction and free modes, saved positions when complete, automatic fCoSE fallback, explicit relayout and keyboard `F` fit |
| Details | Revision-bound character and relationship Slideover records with focus restoration |
| Snapshot contract | Zod-validated `WorkSnapshotInput` V1 with stable keys, provenance, evidence, optional layouts and size/depth limits |
| Public contract | `WorkGraphDTO` V2 with private provenance removed and strong revision ETags |
| Persistence | PostgreSQL `works` plus immutable `work_snapshots`, current pointer and configurable retention |
| Content operations | Atomic create/update/delete, canonical content hash no-op, version history and ETag preconditions |
| Content API | Bearer-key-protected CRUD with no-store responses and delete confirmation |
| CLI | `validate`, `list`, `get`, `create`, `update`, `versions`, `delete`, local/remote write guards |
| Repository Skill | Work/adaptation disambiguation, source and evidence policy, complete-snapshot updates and public verification |
| E2E safety | Dedicated loopback `relationship_diagram_test`, automatic migration and fixture cleanup |

## Current Quality Gates

The non-E2E commands were run locally on 2026-07-24. The Playwright row retains the latest recorded 2026-07-23 result:

| Command | Result |
| --- | --- |
| `pnpm lint` | Pass |
| `pnpm typecheck` | Pass |
| `pnpm build` | Pass; only Rolldown plugin-timing warnings |
| `pnpm test` | Pass: 21 files, 168 tests |
| `pnpm test:e2e` | Not rerun; latest result: 3 pass, 7 fail, 2 skip across 12 project cases |

### Known Playwright Drift

- The desktop CRUD loop and catalogue/detail scenario expect a level-one work heading that is absent from the current page.
- Catalogue/detail and missing-work heading assertions fail in desktop, tablet and mobile projects for the same reason.
- Reading-progress behavior still passes in all three viewport projects.
- CRUD is intentionally skipped outside the desktop project.

These failures are documentation of current divergence, not approval of the behavior. The UI implementation and tests need an explicit product/accessibility decision before either side is changed.

## Current Data and Deployment Assumptions

- The repository does not guarantee any particular work exists in a developer's database. A clean database has an empty public catalogue.
- The only checked-in migration baseline is `drizzle/0000_content_snapshots.sql`.
- The application targets the Nitro `node-server` preset by default.
- `compose.yaml` provides the local PostgreSQL 17 service, creates the dedicated test database, and persists development data in the `postgres-data` named volume. The Nuxt application still runs on the host during normal local development.
- The project has no user authentication or browser management interface. Content writes require `RELATIONSHIP_API_KEY` and are expected to come from the Skill/CLI workflow.

## Next Maintenance Work

1. Decide whether `/works/:slug` should restore an `sr-only` level-one heading for accessibility while keeping the visible masthead removed.
2. Rerun Playwright and align its heading assertions with the accepted accessibility decision.
3. Keep snapshot-contract, Skill references and public rendering tests synchronized whenever graph data fields change.

See [README](../README.md), [domain vocabulary](../CONTEXT.md), the [content-production ADR](adr/0001-skill-driven-content-production.md), and the [first-use Skill guide](creating-work-graph-data.md).
