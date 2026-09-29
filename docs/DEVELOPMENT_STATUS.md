# Development Status

Audited against the repository on 2026-09-29.

## Summary

The Skill-driven content pipeline and public relationship-graph application are implemented. A repository Skill produces source-backed complete snapshots, the `graph:data` CLI validates and writes them through the protected content API, PostgreSQL stores immutable versions, and the public application projects the current snapshot into a spoiler-aware `WorkGraphDTO`.

The chapter-reading feature adds a separate local ZIP content store, URL-based chapter selection, chapter-before graph boundaries and repeatable character activity ranges. The latest complete Vitest run passed on 2026-09-29 (28 files, 190 tests). Focused Playwright coverage of reading and existing public graph pages passed on desktop, tablet and mobile (18 tests). The complete Playwright suite, including content CRUD, has not been rerun at this revision.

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
| Repository Skills | `work-graph-data` researches and manages complete graph snapshots; `work-reading-data` preserves original chapter text, packages local ZIPs and coordinates edition/mapping verification |
| Chapter reading | `/list` intersects published works with local ZIPs; `/list/:slug?chapter=:id` has a desktop directory/mobile drawer and opaque collapsible text overlay; no browser text cache or saved progress |
| Reading storage/CLI | `READING_DATA_DIR`, strict manifest/UTF-8 ZIP validation, atomic `reading:data pack`, independent graph association and no-store read APIs |
| Character lifecycle | Optional inclusive multi-interval `activeRanges`, exits/reentries in progress mode, legacy cumulative visibility and all-character full mode |
| Local services | Compose-managed PostgreSQL 17 with a `postgres-data` named volume and first-use test-database initialization; Nuxt normally runs on the host |
| E2E safety | Dedicated loopback `relationship_diagram_test`, automatic migration and fixture cleanup |

## Current Quality Gates

Commands and their verification scope are recorded separately:

| Command | Result |
| --- | --- |
| `pnpm lint` | Pass on 2026-09-29 |
| `pnpm typecheck` | Pass on 2026-09-29 |
| `pnpm build` | Pass on 2026-09-29 |
| `pnpm test` | Pass on 2026-09-29: 28 files, 190 tests |
| `work-reading-data` Skill validator | Pass on 2026-09-29 |
| `pnpm test:e2e tests/e2e/reading.spec.ts tests/e2e/public-graph.spec.ts` | Pass on 2026-09-29: 18 tests across desktop, tablet and mobile |
| Complete `pnpm test:e2e` | Not rerun at this revision; the historical 2026-07-27 attempt was blocked by unavailable local PostgreSQL |

PostgreSQL was available for the 2026-09-29 integration and focused browser runs. The historical full-suite startup blocker above is not a claim that the current environment is blocked; the full content-CRUD browser coverage remains unverified at this revision.

## Current Data and Deployment Assumptions

- The repository does not guarantee any particular work exists in a developer's database. A clean database has an empty public catalogue.
- The only checked-in migration baseline is `drizzle/0000_content_snapshots.sql`.
- `compose.yaml` provides the local PostgreSQL 17 service, creates the dedicated test database on the first initialization of an empty volume, and persists development data in the `postgres-data` named volume.
- The Nuxt application normally runs on the host and targets the Nitro `node-server` preset. The repository currently has no application Dockerfile.
- Stopping Docker Desktop makes database-backed APIs, content CLI operations, integration tests and E2E unavailable until PostgreSQL is restored; an existing named volume retains its data across ordinary container recreation.
- Local original-text ZIPs are independently stored on the application host and must accompany deployment or use a persistent mount; database backups do not include chapter text. No real-work reading package was created as part of this feature.
- The project has no user authentication or browser management interface. Content writes require `RELATIONSHIP_API_KEY` and are expected to come from the Skill/CLI workflow.
- Database backups cover whole-system disaster recovery. Per-work `graph:data export/import` provides portable current-snapshot transfer and is not a replacement for those backups.

## Next Maintenance Work

1. Rerun the complete `pnpm test:e2e` suite, including content CRUD, then replace its historical environment-blocked row with the current result.
2. Add application containerization only when a deployment target requires it; local development does not currently need a Nuxt container.
3. Keep snapshot contracts, portable-data behavior, Skill references and public rendering tests synchronized whenever graph fields change.

See [README](../README.md), [domain vocabulary](../CONTEXT.md), the [content-production ADR](adr/0001-skill-driven-content-production.md), and the [first-use Skill guide](creating-work-graph-data.md).
