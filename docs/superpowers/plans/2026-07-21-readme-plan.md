# Developer README Implementation Plan

**Status:** Completed by commit `7aaefce`; README was refreshed again after the administration foundation landed.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Nuxt starter README with a Chinese developer onboarding guide that accurately describes the implemented public relationship graph, local setup, architecture, APIs, validation and future roadmap.

**Architecture:** Treat source files as the authority and keep README at the project-usage level rather than duplicating schemas or agent rules. Use two Mermaid diagrams to explain the runtime graph pipeline and revision-consistent detail flow, and clearly label admin/versioning and AI generation as future work.

**Tech Stack:** Markdown, Mermaid, Nuxt 4, Nuxt UI 4, TypeScript, Cytoscape.js, PostgreSQL, Drizzle ORM, Vitest, Playwright

---

### Task 1: Replace the starter README with a developer onboarding guide

**Files:**
- Modify: `README.md`
- Reference: `.env.example`
- Reference: `package.json`
- Reference: `compose.yaml`
- Reference: `server/api/works/`
- Reference: `app/features/graph/`
- Reference: `docs/superpowers/specs/2026-07-20-relationship-diagram-design.md`

- [x] **Step 1: Reconfirm the documented facts from authoritative files**

Run:

```bash
cat package.json
cat .env.example
docker compose config --quiet
rg --files server/api/works app/features/graph tests docs/superpowers/plans | sort
```

Expected: the available scripts, environment variables, four public API route files, graph contract files, test suites and three phase plans match the README design spec.

- [x] **Step 2: Replace the Nuxt starter content**

Write `README.md` with these sections in this order:

```text
# Relationship Diagram
项目定位和“公开图谱基础阶段已完成”的状态说明

## 已实现能力
## 技术栈
## 系统架构
## 数据与版本流程
## 本地开发
### 环境要求
### 安装与环境变量
### 启动 PostgreSQL
### 迁移开发库和测试库
### 启动 Nuxt
## 常用命令
## 公开 API
## 图谱数据契约
## 测试
## 目录结构
## 当前限制
## 后续规划
## 设计与实施文档
```

The introduction must explicitly state that the public browsing foundation is implemented while the admin review workflow and AI content pipeline remain planned work.

- [x] **Step 3: Add the runtime graph pipeline diagram**

Use this Mermaid structure, keeping labels concise and implementation-accurate:

```mermaid
flowchart LR
    PG[(PostgreSQL)] --> Repo[Published work repository]
    Repo --> API[Nuxt public API]
    API --> Parse[Zod WorkGraphDTO validation]
    Parse --> Project[Spoiler-safe projection]
    Project --> Adapt[Cytoscape element adapter]
    Adapt --> Canvas[Cytoscape canvas]
    Project --> List[Semantic list fallback]
```

Immediately below the diagram, explain that only `currentPublishedRevisionId` joined to a `published` revision can reach public endpoints, and that `projectGraph` is the only public construction boundary for `ProjectedGraph`.

- [x] **Step 4: Add the revision-consistent details diagram**

Use this Mermaid sequence diagram:

```mermaid
sequenceDiagram
    participant Page as Work page
    participant Detail as Detail API
    participant Repo as Published repository
    Page->>Detail: GET entity + If-Match revision ETag
    Detail->>Repo: Read current published revision
    alt Revision matches
        Repo-->>Detail: Public entity DTO
        Detail-->>Page: 200 + matching revision
    else Revision changed
        Detail-->>Page: 412 Precondition Failed
        Page->>Page: Clear selection and refresh graph with cache-buster
    end
```

State that the client also validates the response revision before rendering details, so cached graph A cannot display detail content from revision B.

- [x] **Step 5: Document a copyable local setup**

Use `pnpm` only and include all required commands:

```bash
pnpm install
cp .env.example .env
docker compose up -d
pnpm db:migrate
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test pnpm db:migrate
pnpm dev
```

Explain that the application is available at `http://localhost:3000`, PostgreSQL binds to `127.0.0.1:5432`, and a fresh database has no published works because the admin authoring UI and seed command are not implemented yet.

- [x] **Step 6: Document commands, APIs and project structure without duplicating source**

The command table must include the exact `package.json` scripts: `dev`, `build`, `preview`, `generate`, `typecheck`, `test`, `test:watch`, `test:e2e`, `db:generate`, and `db:migrate`.

The API table must include:

```text
GET /api/works
GET /api/works/:slug/graph
GET /api/works/:slug/characters/:key
GET /api/works/:slug/relationships/:key
```

Mention public caching (`max-age=60`, `stale-while-revalidate=300`), revision ETags, and strong `If-Match` for detail consistency. Link graph schemas, projection, Cytoscape adapter, database schema and public repository instead of reproducing their fields.

- [x] **Step 7: Keep roadmap and contributor boundaries explicit**

List these as planned, not implemented:

```text
docs/superpowers/plans/2026-07-20-admin-versioning-plan.md
docs/superpowers/plans/2026-07-20-ai-content-pipeline-plan.md
```

Do not add agent operation, worktree, commit, review or delegation instructions. Those belong outside the developer onboarding README.

### Task 2: Validate and commit the README

**Files:**
- Modify: `README.md`

- [x] **Step 1: Check commands and Docker configuration**

Run:

```bash
node --input-type=module -e "const p = JSON.parse(await (await import('node:fs/promises')).readFile('package.json', 'utf8')); const required = ['dev','build','preview','generate','typecheck','test','test:watch','test:e2e','db:generate','db:migrate']; const missing = required.filter(name => !p.scripts[name]); if (missing.length) throw new Error('Missing scripts: ' + missing.join(', '))"
docker compose config --quiet
```

Expected: both commands exit 0.

- [x] **Step 2: Check every repository-relative Markdown link**

Run:

```bash
node --input-type=module -e "const fs = await import('node:fs/promises'); const text = await fs.readFile('README.md', 'utf8'); const links = [...text.matchAll(/\[[^\]]+\]\((?!https?:|#)([^)]+)\)/g)].map(match => match[1].split('#')[0]); const missing = []; for (const link of links) { try { await fs.access(link) } catch { missing.push(link) } } if (missing.length) throw new Error('Missing README links: ' + missing.join(', '))"
```

Expected: exit 0 with no missing paths.

- [x] **Step 3: Check scope and formatting**

Run:

```bash
rg -n "npm install|yarn|bun|worktree|subagent|代码审查流程|AI 管线已实现|管理端已实现" README.md
git diff --check -- README.md
git diff -- README.md
```

Expected: the first command has no matches; `git diff --check` exits 0; the final diff contains only the intended README replacement.

- [x] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: add developer project guide"
```
