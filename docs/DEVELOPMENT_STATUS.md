# Development Status

Updated: 2026-07-22

## Current Milestone

The repository is migrating from an administrator-managed publishing workflow to a Skill-driven snapshot workflow. The administrator UI, Better Auth, JSON import, review, and publish services have been removed. Public graph behavior remains the product core.

The private `WorkSnapshotInput` contract, two-table JSONB baseline, public snapshot projection, atomic version repository, protected content HTTP API, deterministic `graph:data` CLI, and real Cytoscape browser closure are complete. Both development and test databases have applied the clean migration successfully.

## Capability Matrix

| Area | Status | Evidence |
| --- | --- | --- |
| Public catalogue and graph | Complete | Current JSONB snapshot projection, spoiler controls, details, ETags, semantic list, responsive Cytoscape |
| Legacy admin/auth workflow | Removed | Runtime, tests, scripts, and dependencies deleted |
| Snapshot contract | Complete | Stable keys, references, sources, evidence, URL/text safety, byte/depth limits |
| JSONB database baseline | Complete | Two tables, immutable version rows, current pointer, cascade deletion |
| Public JSONB repository | Complete | Current snapshot join and private-to-public DTO mapper |
| Atomic content operations | Complete | Create, canonical hash no-op, replace, retention, history, permanent delete |
| Protected content API | Complete | Bearer key, 1 MiB/depth/schema checks, exact ETag and delete confirmation |
| `graph:data` CLI | Complete | Validate/list/get/create/update/delete/versions, `.env` precedence, remote-write and delete guards |
| Repository Codex Skill | Pending | Online research, source evidence, stable-key updates |
| Browser closure | Complete | CLI V1 create → Cytoscape 3/2 → V2 update 4/3 + new ETag → permanent delete |

## Verification Evidence

- Legacy removal slice: ESLint passed; 5 public test files and 73 tests passed; Nuxt typecheck passed.
- Snapshot contract slice: 14 contract tests passed; 40 related graph tests passed.
- Database slice: migration applied to both loopback databases; `content-schema.test.ts` passed 2/2.
- Public JSONB slice: 6 focused files and 64 tests passed; Nuxt typecheck passed.
- Atomic repository slice: 3 focused files and 11 tests passed; Nuxt typecheck passed.
- Protected API slice: targeted ESLint passed; 3 focused files and 23 tests passed; Nuxt typecheck passed.
- CLI slice: targeted ESLint passed; 23 CLI/schema tests passed; Nuxt typecheck and real fixture validation passed.
- Browser closure slice: 39 component/page tests passed; desktop Chromium CRUD/render and existing public scenarios passed 3/3; targeted ESLint and Nuxt typecheck passed.

## Current Database State

The old development and test data was intentionally deleted as part of the approved clean reset. A new snapshot can now be submitted through the content API or `graph:data` CLI. The new baseline is `drizzle/0000_content_snapshots.sql`.

## Active Execution Order

1. Package the Codex Skill.
2. Remove remaining obsolete documents and run all quality gates.

See the [approved design](superpowers/specs/2026-07-22-skill-driven-graph-data-design.md) and [implementation plan](superpowers/plans/2026-07-22-skill-driven-graph-data-plan.md).
