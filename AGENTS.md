# Repository Guidelines

## Project Structure & Module Organization

Nuxt application code lives in `app/`: pages are under `app/pages/`, reusable UI under `app/components/`, and domain-facing client logic under `app/features/`. Server routes, repositories, authentication, and database utilities live in `server/`. PostgreSQL schemas are defined in `server/database/`, with generated migrations in `drizzle/`. Tests mirror responsibilities: `tests/unit/`, `tests/integration/`, `tests/nuxt/`, `tests/performance/`, and Playwright scenarios in `tests/e2e/`.

## Coding Style & Naming Conventions

Use TypeScript, Vue 3 Composition API, two-space indentation, and repository ESLint rules. Name Vue components in PascalCase (`RelationshipGraph.client.vue`), feature modules in kebab-case (`rate-limit.ts`), Vitest files `*.test.ts`, and Playwright files `*.spec.ts`. Keep HTTP handlers thin; place validation and transactional rules in feature services or repositories. Use Zod at external data boundaries.

- 尽量使用 Tailwind CSS，避免在 `<style scoped>` 中写样式。
- 字体族通常只在 `html`/`body` 全局声明一次；仅为具有明确特殊排版角色的元素覆盖字体。编写 Tailwind CSS 时优先利用父元素的字体、字号、字重和颜色继承，结合元素默认样式，避免重复或多余的 class 与 DOM 元素。
- 尽量使用 Nuxt UI 组件，避免直接写原生 `<button>` 标签。

## Testing Guidelines

Write a failing regression test before changing behavior. Use the isolated `relationship_diagram_test` database for database tests; never point destructive fixtures at development or remote databases. Run focused tests while iterating, then `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` before handoff.

## Commit & Pull Request Guidelines

History follows Conventional Commits, for example `feat(auth): add single-administrator sessions` and `fix(graph): recover from lazy-load failures`. Keep commits scoped and imperative. Pull requests should explain user-visible behavior, database migrations, security implications, and verification commands; link the relevant issue or plan and include screenshots for UI changes.

## Security & Configuration

Copy `.env.example`; never commit real secrets. Public sign-up is disabled. Enable `AUTH_TRUST_X_FORWARDED_FOR` only behind a proxy that overwrites and sanitizes that header. Require server-side `requireAdmin()` checks for management APIs; client middleware is navigation assistance only.

## Agent skills

### Issue tracker

Issues and PRDs are tracked in GitHub Issues for `ca091/relationship-diagram`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

This is a single-context repository using root `CONTEXT.md` and `docs/adr/`. See `docs/agents/domain.md`.

## 禁用 superpowers skills
