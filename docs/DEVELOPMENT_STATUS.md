# Development Status

Audited against the repository on 2026-07-27.

## Summary

The Skill-driven content pipeline and public relationship-graph application are implemented. A repository Skill produces source-backed complete snapshots, the `graph:data` CLI validates and writes them through the protected content API, PostgreSQL stores immutable versions, and the public application projects the current snapshot into a spoiler-aware `WorkGraphDTO`.

The latest complete non-E2E gate run passed on 2026-07-24. Repository lint and focused Skill/CLI contract tests passed during this audit on 2026-07-27. Playwright was attempted again the same day but did not reach test execution because the local Docker daemon, and therefore the test PostgreSQL service, was unavailable. This document does not claim a current green E2E run.

## Implemented Capabilities

| Area | Current implementation |
| --- | --- |
| Public catalogue | API-backed work list, title search, empty/error/retry states and links to `/works/:slug` |
| Graph workspace | Full-viewport graph layout with overlay command rail and route-safe back control |
| Spoiler boundary | Chapter/episode slider and number input, persisted progress, explicit full-view confirmation |
| Exploration | Character search, faction and relationship checkbox popovers, graph/list switch; single-click contextual focus with repeat-click clearing and double-click details |
| Layout | Faction and free modes, saved positions when complete, automatic fCoSE for dense or incompletely positioned graphs, explicit relayout and keyboard `F` fit |
| Details | Revision-bound character and relationship Slideover records; closing the panel preserves the current Graph Selection |
| Snapshot contract | Zod-validated `WorkSnapshotInput` V1 with stable keys, provenance, evidence, optional layouts and size/depth limits |
| Public contract | `WorkGraphDTO` V2 with private provenance removed and strong revision ETags |
| Persistence | PostgreSQL `works` plus immutable `work_snapshots`, current pointer and configurable retention |
| Content operations | Atomic create/update/delete, canonical content hash no-op, version history and ETag preconditions |
| Content API | Bearer-key-protected CRUD with no-store responses and delete confirmation |
| CLI | `validate`, `list`, `get`, `create`, `update`, `export`, `import`, `versions` and `delete`, with local/remote write guards |
| Portable data | Git-ignored per-work `snapshot.json` plus adapter-derived `cytoscape.json`; import performs create-or-ETag-update and regenerates both files |
| Repository Skill | Work/adaptation disambiguation, source/evidence policy, bounded completeness audit, complete-snapshot updates and public verification |
| Local services | Compose-managed PostgreSQL 17 with a `postgres-data` named volume and first-use test-database initialization; Nuxt normally runs on the host |
| E2E safety | Dedicated loopback `relationship_diagram_test`, automatic migration and fixture cleanup |

## Current Quality Gates

Full-suite rows retain their last complete local results; focused checks and the E2E attempt record this audit separately:

| Command | Result |
| --- | --- |
| `pnpm lint` | Pass on 2026-07-27 |
| `pnpm typecheck` | Pass on 2026-07-24 |
| `pnpm build` | Pass on 2026-07-24; only Rolldown plugin-timing warnings |
| `pnpm test` | Pass on 2026-07-24: 21 files, 168 tests |
| Focused Skill/CLI Vitest | Pass on 2026-07-27: 3 files, 20 tests |
| `pnpm test:e2e` | Blocked before test execution on 2026-07-27: the Docker daemon/local test PostgreSQL was unavailable, so the Playwright web server did not become ready |

The current E2E assertion result is unknown until the suite runs with PostgreSQL available. Source inspection shows the catalogue and semantic-list headings expected by the checked-in tests are present, so the previously recorded heading-drift diagnosis is no longer treated as current.

## Current Data and Deployment Assumptions

- The repository does not guarantee any particular work exists in a developer's database. A clean database has an empty public catalogue.
- The only checked-in migration baseline is `drizzle/0000_content_snapshots.sql`.
- `compose.yaml` provides the local PostgreSQL 17 service, creates the dedicated test database on the first initialization of an empty volume, and persists development data in the `postgres-data` named volume.
- The Nuxt application normally runs on the host and targets the Nitro `node-server` preset. The repository currently has no application Dockerfile.
- Stopping Docker Desktop makes database-backed APIs, content CLI operations, integration tests and E2E unavailable until PostgreSQL is restored; an existing named volume retains its data across ordinary container recreation.
- The project has no user authentication or browser management interface. Content writes require `RELATIONSHIP_API_KEY` and are expected to come from the Skill/CLI workflow.
- Database backups cover whole-system disaster recovery. Per-work `graph:data export/import` provides portable current-snapshot transfer and is not a replacement for those backups.

## Next Maintenance Work

1. Start the local PostgreSQL service and rerun `pnpm test:e2e`, then replace the environment-blocked row with the actual result.
2. Add application containerization only when a deployment target requires it; local development does not currently need a Nuxt container.
3. Keep snapshot contracts, portable-data behavior, Skill references and public rendering tests synchronized whenever graph fields change.

See [README](../README.md), [domain vocabulary](../CONTEXT.md), the [content-production ADR](adr/0001-skill-driven-content-production.md), and the [first-use Skill guide](creating-work-graph-data.md).
