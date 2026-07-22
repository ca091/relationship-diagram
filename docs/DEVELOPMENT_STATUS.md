# Development Status

Updated: 2026-07-22

## Current Milestone

The repository is migrating from an administrator-managed publishing workflow to a Skill-driven snapshot workflow. The administrator UI, Better Auth, JSON import, review, and publish services have been removed. Public graph behavior remains the product core.

The private `WorkSnapshotInput` contract is complete and validated by focused tests. PostgreSQL has been reset to a clean baseline containing only `works` and `work_snapshots`; both development and test databases have applied the new migration successfully.

## Capability Matrix

| Area | Status | Evidence |
| --- | --- | --- |
| Public catalogue and graph | Complete before repository migration | Spoiler projection, details, ETags, semantic list, responsive Cytoscape |
| Legacy admin/auth workflow | Removed | Runtime, tests, scripts, and dependencies deleted |
| Snapshot contract | Complete | Stable keys, references, sources, evidence, URL/text safety, byte/depth limits |
| JSONB database baseline | Complete | Two tables, immutable version rows, current pointer, cascade deletion |
| Public JSONB repository | In progress | Existing normalized-table repository must be replaced |
| Atomic content operations | Pending | Create, no-op hash, replace, retention, history, permanent delete |
| Protected content API | Pending | Bearer key, bounded body, exact ETag and delete confirmation |
| `graph:data` CLI | Pending | Local/remote policy and deterministic CRUD client |
| Repository Codex Skill | Pending | Online research, source evidence, stable-key updates |
| Browser closure | Pending | CLI create/update/delete through a real Cytoscape instance |

## Verification Evidence

- Legacy removal slice: ESLint passed; 5 public test files and 73 tests passed; Nuxt typecheck passed.
- Snapshot contract slice: 14 contract tests passed; 40 related graph tests passed.
- Database slice: migration applied to both loopback databases; `content-schema.test.ts` passed 2/2.

## Current Database State

The old development and test data was intentionally deleted as part of the approved clean reset. The new databases are empty until the content API and CLI are implemented. The new baseline is `drizzle/0000_content_snapshots.sql`.

## Active Execution Order

1. Reconnect the public repository to JSONB snapshots.
2. Add atomic content repository operations.
3. Add protected content HTTP routes.
4. Add the deterministic CLI.
5. Prove CLI-to-Cytoscape rendering in Playwright.
6. Package the Codex Skill.
7. Remove remaining obsolete documents and run all quality gates.

See the [approved design](superpowers/specs/2026-07-22-skill-driven-graph-data-design.md) and [implementation plan](superpowers/plans/2026-07-22-skill-driven-graph-data-plan.md).
