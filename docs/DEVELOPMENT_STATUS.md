# Development Status

Updated: 2026-07-21

## Current Milestone

The public relationship graph and the administration engineering foundation are complete. A single administrator can be bootstrapped and authenticated, admin navigation is protected, and sign-in is guarded by PostgreSQL-backed rate limiting. Content still cannot be created, edited, validated, imported, or published through the application.

## Capability Matrix

| Area | Status | Delivered |
| --- | --- | --- |
| Public catalogue and graph | Complete | Published snapshots, spoiler-safe projection, entity details, ETags, semantic list, responsive graph |
| Graph contract and rendering | Complete | `WorkGraphDTO` v2, faction/free saved layouts, lazy Cytoscape loading, failure recovery |
| Engineering quality gates | Complete | ESLint, typecheck, Vitest, production build, PostgreSQL-backed Playwright CI |
| Administrator foundation | Complete | Better Auth, disabled public sign-up, single-admin bootstrap, session role, server guard |
| Login protection | Complete | Trusted-proxy-aware IP handling, HMAC rate-limit keys, atomic fixed-window buckets, responsive login page |
| Revision and JSON import services | Not started | Next planned milestone |
| Admin authoring workspace | Not started | Depends on revision/import services |
| AI content pipeline | Not started | Must reuse the future draft, validation, and publish services |

## Verification Baseline

The current `main` baseline passes:

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test` — 14 files, 130 tests
- `pnpm build`
- `pnpm test:e2e` — 9 desktop/tablet/mobile scenarios
- `pnpm exec drizzle-kit check`

## Next Iteration

Implement the [Revision and Import Services plan](superpowers/plans/2026-07-21-revision-import-plan.md): extend managed-content persistence, add immutable draft cloning and diffing, evidence-aware validation, atomic publishing, version-protected JSON preview/commit, and guarded admin APIs. After that, implement the [Admin Authoring Workspace plan](superpowers/plans/2026-07-21-admin-workspace-plan.md).

## Known Follow-ups

- Concurrent bootstrap attempts for the same email remain database-safe but one caller may receive a uniqueness error instead of the existing administrator result.
- Rate-limit cleanup currently runs on each sign-in attempt; this is acceptable for one administrator but can move to scheduled or sampled maintenance if protected endpoints expand.
- The login route is functional, but `/admin/works` is intentionally deferred to the authoring-workspace phase.
