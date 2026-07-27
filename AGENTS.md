# Repository Guidelines

<!-- CODEGRAPH_START -->
## CodeGraph

This repository is indexed in `.codegraph/`. Use `codegraph explore "<question or symbols>"` before `rg`, `find`, or broad file reads when locating or understanding code. Fall back to normal search only after CodeGraph has established the relevant symbols and call paths.
<!-- CODEGRAPH_END -->

## Project Structure

- `app/pages/` contains the public catalogue and `/works/[slug]` graph workspace; `app/layouts/` owns their page shells.
- `app/components/relationship/` contains the Nuxt UI control deck, Cytoscape canvas, semantic list and detail drawer. Keep page orchestration out of these presentation components.
- `app/composables/` owns reusable client state such as persisted graph-view preferences.
- `app/features/graph/` owns graph schemas, projection, selection and the Cytoscape adapter. Framework-neutral graph rules belong here rather than in Vue components.
- `server/api/works/` exposes public read-only endpoints; `server/api/content/works/` exposes Bearer-key-protected full-snapshot CRUD endpoints. Keep both handler families thin.
- `server/features/content/` owns snapshot writes, version retention, content hashes and concurrency rules; `server/features/works/` maps stored snapshots to public DTOs.
- `server/database/` owns the PostgreSQL/Drizzle schema and connection; `drizzle/` contains generated migrations.
- `scripts/graph-data/` implements the deterministic `graph:data` CLI. The CLI creates the Git-ignored `data/` directory on demand for local imports and exports; it is not a source-of-truth content store.
- `compose.yaml` and `docker/` define the local PostgreSQL service and test-database initialization; the Nuxt application normally runs on the host during development.
- `.agents/skills/work-graph-data/` owns researched content-production policy, completeness checks, examples and supporting scripts.
- `tests/` is split into `unit`, `integration`, `nuxt`, `performance`, `setup` and Playwright `e2e` suites. Shared deterministic inputs belong in `tests/fixtures/`.
- `docs/adr/` records architecture decisions, `docs/agents/` records agent workflows, and root `CONTEXT.md` defines the domain vocabulary.

Latest gate results and current environment blockers are recorded in `docs/DEVELOPMENT_STATUS.md`; do not claim the full suite is green without rerunning it.

## Coding Style

Use TypeScript, Vue 3 Composition API, two-space indentation and repository ESLint rules. Name Vue components in PascalCase (`RelationshipGraph.client.vue`), feature modules in kebab-case, Vitest files `*.test.ts` and Playwright files `*.spec.ts`.

Keep HTTP handlers thin. Put validation, transaction and projection rules in schemas, repositories or feature modules. Validate every external boundary with Zod.

- 尽量使用 Tailwind CSS，避免在 `<style scoped>` 中写样式。
- 字体族通常只在 `html`/`body` 全局声明一次；仅为具有明确特殊排版角色的元素覆盖字体。编写 Tailwind CSS 时优先利用父元素的字体、字号、字重和颜色继承，结合元素默认样式，避免重复或多余的 class 与 DOM 元素。
- 尽量使用 Nuxt UI 组件，避免直接写原生 `<button>` 标签。

## Testing

Write a failing regression test before changing behavior. Use the isolated `relationship_diagram_test` database for database tests and E2E; never point destructive fixtures at development or remote databases. E2E startup intentionally rejects non-loopback hosts and database names other than `relationship_diagram_test`.

Run focused tests while iterating. Before handoff, run the applicable quality gates and report failures accurately; do not rewrite unrelated failing tests merely to make a documentation or isolated change appear green.

## Content Data

Create and update real works through `$work-graph-data` and `graph:data`. Do not hand-write HTTP mutations, access the database directly, commit generated snapshots, or hand-author Cytoscape-specific data; only `graph:data export` may derive Cytoscape elements through the repository adapter.

Treat database backups as whole-system disaster recovery, not as a substitute for the per-work `graph:data export/import` workflow. Conversely, Git-ignored files under `data/` are not database backups or source-of-truth content.

Updates replace the complete snapshot. Preserve stable keys, unaffected entities, sources, evidence, layouts and intentional order. Remote create/update/import requires `--confirm-write`; deletion requires explicit user intent and an exact `--confirm <slug>`.

## Security and Configuration

Copy `.env.example` and never commit real secrets. The application currently has no user authentication, public sign-up or administrator UI. Public routes are read-only; every `/api/content/works` route requires `RELATIONSHIP_API_KEY` as a Bearer token.

Use `RELATIONSHIP_API_BASE_URL` only for the CLI target. Do not put credentials in URLs, snapshots, source records, prompts or logs. Respect `If-Match`/ETag preconditions rather than bypassing concurrency checks.

## Commits and Pull Requests

Use Conventional Commits, for example `feat(graph): add relationship filtering` or `docs(skill): clarify first-use prompts`. Keep commits scoped and imperative. Pull requests should describe user-visible behavior, database or security implications and the exact verification commands run; include screenshots for visible UI changes.

## Agent Documentation

- Issues and PRDs use GitHub Issues for `ca091/relationship-diagram`; see `docs/agents/issue-tracker.md`.
- The repository currently has GitHub's default labels rather than the five canonical agent triage labels; see `docs/agents/triage-labels.md` and verify with `gh label list` before applying labels.
- Domain vocabulary lives in root `CONTEXT.md`; architecture decisions live in `docs/adr/`; see `docs/agents/domain.md`.

## 禁用 superpowers skills
