# Skill-Driven Graph Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the administrator workflow with a repository-local Codex Skill, deterministic CLI, authenticated snapshot CRUD API, and a clean two-table JSONB persistence model while preserving the public Cytoscape experience.

**Architecture:** A Codex Skill researches works and creates a validated `WorkSnapshotInput`; a CLI sends complete snapshots to a Bearer-key API. PostgreSQL stores immutable JSONB snapshots and points each work at its current snapshot; the public repository converts that snapshot into the existing `WorkGraphDTO`, spoiler projection, and Cytoscape adapter.

**Tech Stack:** Nuxt 4, Vue 3, TypeScript 6, H3/Nitro, Zod 4, PostgreSQL 17, Drizzle ORM/Kit, Cytoscape.js, Vitest, Playwright, pnpm.

**Approved design:** `docs/superpowers/specs/2026-07-22-skill-driven-graph-data-design.md`

**Execution constraints:** Work on the current local branch without a worktree. Preserve the user's existing `.gitignore` modification and never stage it. Use focused ESLint and Vitest commands during tasks; run full typecheck only at slice boundaries and all full gates once at the end.

---

## File map

New domain and persistence files:

- `app/features/graph/work-snapshot.schema.ts` — authoritative AI/CLI/API snapshot input contract.
- `server/features/content/snapshot-hash.ts` — canonical JSON and SHA-256 content identity.
- `server/features/content/content.errors.ts` — typed repository and API errors.
- `server/features/content/content.repository.ts` — snapshot reads, writes, retention, and deletion.
- `server/features/works/work-graph.mapper.ts` — private snapshot to public `WorkGraphDTO` conversion.
- `server/utils/content-api-auth.ts` — Bearer key validation.
- `server/utils/content-api-http.ts` — bounded body, exact ETag, delete confirmation, and error mapping.
- `server/api/content/works/**` — protected CRUD and version routes.
- `scripts/graph-data.ts` and `scripts/graph-data/**` — deterministic command entry point, environment policy, and HTTP client.
- `.agents/skills/work-graph-data/**` — Codex Skill, research rules, contract reference, and example.

Rewritten files:

- `server/database/schema.ts`, `drizzle.config.ts`, `drizzle/**` — two-table clean baseline.
- `server/features/works/public-work.repository.ts` — JSONB current-snapshot reads.
- `tests/fixtures/fictional-work.ts`, database fixtures, E2E setup, README, status, and environment docs.

Deleted areas:

- `app/pages/admin`, `app/components/admin`, `app/features/admin`, admin middleware/composables/client.
- `server/api/admin`, `server/api/auth`, `server/auth`, import/revision features, admin/rate-limit utilities.
- Better Auth bootstrap, all admin/auth/import/revision tests, old migrations, and obsolete design/plan documents.

---

### Task 1: Remove the administrator and authentication runtime

**Files:**
- Delete: `app/pages/admin/**`, `app/components/admin/**`, `app/features/admin/**`
- Delete: `app/middleware/admin.ts`, `app/composables/useAdminRevision.ts`, `app/lib/auth-client.ts`
- Delete: `server/api/admin/**`, `server/api/auth/**`, `server/auth/**`, `server/middleware/auth-rate-limit.ts`
- Delete: `server/features/import/**`, `server/features/revisions/**`
- Delete: `server/utils/admin-error.ts`, `server/utils/admin-rate-limit.ts`, `server/utils/rate-limit.ts`, `server/utils/require-admin.ts`
- Delete: `server/database/auth-schema.ts`, `scripts/create-admin.ts`
- Delete: admin/auth/import/revision/rate-limit tests listed below
- Modify: `server/database/schema.ts`, `drizzle.config.ts`, `package.json`, `pnpm-lock.yaml`

- [ ] **Step 1: Record the public baseline before deletion**

Run:

```bash
pnpm vitest run tests/unit/graph tests/nuxt/public-graph-api.test.ts tests/nuxt/public-graph-page.test.ts tests/nuxt/relationship-graph.test.ts
```

Expected: all selected public graph tests pass.

- [ ] **Step 2: Delete the obsolete runtime and tests**

Delete the runtime paths above and these test files/directories:

```text
tests/e2e/admin-login.spec.ts
tests/e2e/admin-versioning.spec.ts
tests/fixtures/admin-import.ts
tests/integration/managed-content-schema.test.ts
tests/integration/rate-limit.test.ts
tests/integration/revision-import.test.ts
tests/integration/revision-publishing.test.ts
tests/nuxt/admin-auth.test.ts
tests/nuxt/admin-authorization.test.ts
tests/nuxt/admin-revision-api.test.ts
tests/nuxt/admin-work-list.test.ts
tests/nuxt/import-workspace.test.ts
tests/nuxt/layout-publish.test.ts
tests/nuxt/revision-history.test.ts
tests/unit/create-admin-environment.test.ts
tests/unit/import/**
tests/unit/revisions/**
```

- [ ] **Step 3: Remove authentication and unused editor dependencies**

From `package.json`, remove `admin:create`, `@better-auth/drizzle-adapter`, `better-auth`, `@takumi-rs/core`, and every `@tiptap/*` dependency. Keep Nuxt Image, SEO, UI, Cytoscape, Drizzle, PostgreSQL, Zod, lint, and test dependencies.

In `drizzle.config.ts`, set:

```ts
schema: './server/database/schema.ts'
```

Remove `export * from './auth-schema'` and the `rateLimitBuckets` table/type from `server/database/schema.ts`. Then refresh only the lockfile:

```bash
pnpm install --lockfile-only
```

- [ ] **Step 4: Verify removal and public behavior**

Run:

```bash
rg -n "better-auth|requireAdmin|/api/admin|/admin/login|generation_steps" app server scripts package.json
pnpm eslint app server scripts tests --max-warnings=0
pnpm vitest run tests/unit/graph tests/nuxt/public-graph-api.test.ts tests/nuxt/public-graph-page.test.ts tests/nuxt/relationship-graph.test.ts
pnpm typecheck
```

Expected: `rg` returns no matches; focused tests and the slice typecheck pass.

- [ ] **Step 5: Commit**

```bash
git add app server scripts tests package.json pnpm-lock.yaml drizzle.config.ts
git commit -m "refactor: remove admin and auth workflows"
```

Do not stage `.gitignore`.

---

### Task 2: Define the complete snapshot contract

**Files:**
- Create: `app/features/graph/work-snapshot.schema.ts`
- Create: `tests/unit/graph/work-snapshot-schema.test.ts`
- Modify: `tests/fixtures/fictional-work.ts`

- [ ] **Step 1: Write failing contract tests**

Add tests that parse one valid fixture and reject every broken reference class:

```ts
it('accepts a complete graph snapshot without saved layouts', () => {
  const parsed = workSnapshotInputSchema.parse(fictionalSnapshot)
  expect(parsed.layouts).toEqual({})
  expect(parsed.sources[0]?.key).toBe('source-archive')
})

it.each([
  ['unknown faction', { path: ['characters', 0, 'factionKey'], value: 'missing' }],
  ['unknown source character', { path: ['relationships', 0, 'sourceKey'], value: 'missing' }],
  ['unknown evidence source', { path: ['evidence', 0, 'sourceKey'], value: 'missing' }]
])('rejects %s references', (_label, mutation) => {
  const input = structuredClone(fictionalSnapshot) as Record<string, unknown>
  setPath(input, mutation.path, mutation.value)
  expect(workSnapshotInputSchema.safeParse(input).success).toBe(false)
})
```

Also assert duplicate keys, HTML-like text, non-HTTP URLs, URL credentials, unit overflow, invalid active ranges, unknown layout keys, and the array limits from the design.

- [ ] **Step 2: Run the test and verify it fails**

```bash
pnpm vitest run tests/unit/graph/work-snapshot-schema.test.ts
```

Expected: FAIL because the schema module does not exist.

- [ ] **Step 3: Implement the authoritative Zod schema**

Export these exact public symbols:

```ts
export const WORK_SNAPSHOT_MAX_BYTES = 1024 * 1024
export const WORK_SNAPSHOT_MAX_DEPTH = 20
export const stableKeySchema = z.string().trim().min(1).max(255)
  .regex(/^[a-z0-9]+(?:[-_:][a-z0-9]+)*$/)
export const workSnapshotInputSchema = workSnapshotBaseSchema.superRefine(validateReferences)
  .transform(snapshot => ({ ...snapshot, layouts: snapshot.layouts ?? {} }))
export function parseWorkSnapshotJson(rawJson: string): WorkSnapshotInput
export type WorkSnapshotInput = z.output<typeof workSnapshotInputSchema>
export type WorkSource = WorkSnapshotInput['sources'][number]
export type WorkEvidence = WorkSnapshotInput['evidence'][number]
```

The base object contains `schemaVersion: 1`, work metadata, factions, characters, relationships, sources, evidence, and optional layouts. Source `retrievedAt` is an ISO-8601 string so the payload remains pure JSON. Reuse `relationshipTypeSchema` and layout position rules from `graph.schema.ts`. Arrays preserve display order. Implement one refinement pass using sets for duplicate/reference checks so validation remains linear. `parseWorkSnapshotJson` enforces the 1 MiB UTF-8 limit and depth 20 before JSON parsing and Schema validation; both API and CLI reuse it.

- [ ] **Step 4: Convert the fictional fixture into a paired private/public fixture**

Export both:

```ts
export const fictionalSnapshot = workSnapshotInputSchema.parse({ /* complete source-backed input */ })
export const fictionalWork = workGraphSchema.parse({
  schemaVersion: 2,
  work: { id: 'work-the-signal', ...fictionalSnapshot.work },
  revision: { id: 'revision-1', version: 1 },
  factions: fictionalSnapshot.factions,
  characters: fictionalSnapshot.characters,
  relationships: fictionalSnapshot.relationships,
  layouts: fictionalSnapshot.layouts
})
```

Use source key `source-archive` and evidence for at least one character and one relationship. Do not expose those private arrays through `fictionalWork`.

- [ ] **Step 5: Run focused checks and commit**

```bash
pnpm eslint app/features/graph/work-snapshot.schema.ts tests/fixtures/fictional-work.ts tests/unit/graph/work-snapshot-schema.test.ts
pnpm vitest run tests/unit/graph/work-snapshot-schema.test.ts tests/unit/graph/projection.test.ts tests/unit/graph/cytoscape-elements.test.ts
git add app/features/graph/work-snapshot.schema.ts tests/fixtures/fictional-work.ts tests/unit/graph/work-snapshot-schema.test.ts
git commit -m "feat(data): define complete graph snapshots"
```

---

### Task 3: Reset PostgreSQL to the two-table snapshot baseline

**Files:**
- Rewrite: `server/database/schema.ts`
- Delete and regenerate: `drizzle/**`
- Create: `tests/integration/content-schema.test.ts`

- [ ] **Step 1: Write the failing schema integration test**

The test must insert a work plus two snapshots, point at V2, and verify cascade deletion:

```ts
expect(await db.select().from(workSnapshots).where(eq(workSnapshots.workId, workId)))
  .toHaveLength(2)
await db.delete(works).where(eq(works.id, workId))
expect(await db.select().from(workSnapshots).where(eq(workSnapshots.workId, workId)))
  .toHaveLength(0)
```

Also assert unique `works.slug`, unique `(workId, version)`, positive versions, and 64-character content hashes.

- [ ] **Step 2: Replace the Drizzle schema**

Define only these tables and types:

```ts
export const works = pgTable('works', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: varchar('slug', { length: 255 }).notNull().unique(),
  title: text('title').notNull(),
  unitType: unitTypeEnum('unit_type').notNull(),
  totalUnits: integer('total_units').notNull(),
  currentSnapshotId: uuid('current_snapshot_id')
    .references((): AnyPgColumn => workSnapshots.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
})

export const workSnapshots = pgTable('work_snapshots', {
  id: uuid('id').primaryKey().defaultRandom(),
  workId: uuid('work_id').notNull().references(() => works.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  schemaVersion: integer('schema_version').notNull(),
  payload: jsonb('payload').$type<WorkSnapshotInput>().notNull(),
  contentHash: varchar('content_hash', { length: 64 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, table => [
  unique('work_snapshots_work_version_unique').on(table.workId, table.version),
  index('work_snapshots_work_created_idx').on(table.workId, table.createdAt),
  check('work_snapshots_version_positive', sql`${table.version} > 0`),
  check('work_snapshots_hash_length', sql`char_length(${table.contentHash}) = 64`)
])
```

Export `WorkRow` and `WorkSnapshotRow`. Keep the existing database client and pool configuration.

- [ ] **Step 3: Regenerate a clean migration and reset only the repository Compose databases**

First verify `docker compose config --services` prints only `db`. Then remove the old `drizzle` SQL/meta files and run:

```bash
pnpm exec drizzle-kit generate --name=content_snapshots
docker compose down --volumes --remove-orphans
docker compose up -d
pnpm db:migrate
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test pnpm db:migrate
```

Expected: a new `drizzle/0000_content_snapshots.sql` baseline applies to both empty loopback databases. Never run the reset against a non-loopback URL.

- [ ] **Step 4: Run the integration test and commit**

```bash
pnpm eslint server/database/schema.ts tests/integration/content-schema.test.ts
pnpm vitest run tests/integration/content-schema.test.ts
git add server/database/schema.ts drizzle tests/integration/content-schema.test.ts
git commit -m "feat(data): store immutable JSONB snapshots"
```

---

### Task 4: Reconnect the public repository to JSONB snapshots

**Files:**
- Create: `server/features/works/work-graph.mapper.ts`
- Rewrite: `server/features/works/public-work.repository.ts`
- Rewrite: `tests/integration/public-work.repository.test.ts`
- Modify: `tests/nuxt/public-graph-api.test.ts`

- [ ] **Step 1: Rewrite the repository tests for current snapshots**

Seed `works` and `work_snapshots` with `fictionalSnapshot`. Assert deterministic catalogue order, no result when `currentSnapshotId` is null, the exact revision ID/version, and absence of `sources`, `evidence`, `payload`, and `contentHash` from public JSON.

- [ ] **Step 2: Run the repository test and verify failure**

```bash
pnpm vitest run tests/integration/public-work.repository.test.ts
```

Expected: FAIL because the repository still queries removed normalized tables.

- [ ] **Step 3: Implement the mapper and repository**

The mapper has one export:

```ts
export function toWorkGraphDTO(
  workId: string,
  snapshotId: string,
  version: number,
  payload: unknown
): WorkGraphDTO {
  const snapshot = workSnapshotInputSchema.parse(payload)
  return workGraphSchema.parse({
    schemaVersion: 2,
    work: { id: workId, ...snapshot.work },
    revision: { id: snapshotId, version },
    factions: snapshot.factions,
    characters: snapshot.characters,
    relationships: snapshot.relationships,
    layouts: snapshot.layouts
  })
}
```

`listPublishedWorks()` inner-joins `works.currentSnapshotId` to `workSnapshots.id`. `getPublishedGraphBySlug()` selects the same joined row and delegates to the mapper. Do not return a work whose pointer is null or belongs to another work.

- [ ] **Step 4: Run public regression checks and commit**

```bash
pnpm eslint server/features/works tests/integration/public-work.repository.test.ts tests/nuxt/public-graph-api.test.ts
pnpm vitest run tests/integration/public-work.repository.test.ts tests/nuxt/public-graph-api.test.ts tests/nuxt/graph-details.test.ts tests/unit/graph
pnpm typecheck
git add server/features/works tests/integration/public-work.repository.test.ts tests/nuxt/public-graph-api.test.ts
git commit -m "refactor(public): read current graph snapshots"
```

---

### Task 5: Implement atomic content repository operations

**Files:**
- Create: `server/features/content/snapshot-hash.ts`
- Create: `server/features/content/content.errors.ts`
- Create: `server/features/content/content.repository.ts`
- Create: `tests/unit/content/snapshot-hash.test.ts`
- Create: `tests/integration/content.repository.test.ts`

- [ ] **Step 1: Write failing hash and repository tests**

Hash tests must prove object-key order is ignored and snapshot array order is preserved:

```ts
expect(canonicalJson({ a: 1, b: 2 })).toBe(canonicalJson({ b: 2, a: 1 }))
const reversed = { ...fictionalSnapshot, characters: [...fictionalSnapshot.characters].reverse() }
expect(hashSnapshot(fictionalSnapshot)).not.toBe(hashSnapshot(reversed))
```

Repository tests cover create V1, slug conflict, V2 replacement, identical-content no-op, stale snapshot rejection, list/get/history, configurable retention of three snapshots, old-version read, and permanent cascade deletion.

- [ ] **Step 2: Implement canonical hashing and typed errors**

Export:

```ts
export function canonicalJson(value: unknown): string
export function hashSnapshot(snapshot: WorkSnapshotInput): string
export class ContentNotFoundError extends Error
export class ContentSlugConflictError extends Error
export class ContentPreconditionError extends Error
export class ContentDeleteConfirmationError extends Error
```

`canonicalJson` recursively sorts plain-object keys, preserves arrays, and serializes JSON primitives. `hashSnapshot` returns a lowercase SHA-256 hex digest.

- [ ] **Step 3: Implement the repository contract**

Export an injectable factory with these methods:

```ts
export interface ContentRepository {
  listWorks(): Promise<ContentWorkSummary[]>
  getCurrent(workId: string): Promise<ContentSnapshotRecord>
  listVersions(workId: string): Promise<ContentVersionSummary[]>
  getVersion(workId: string, version: number): Promise<ContentSnapshotRecord>
  create(snapshot: WorkSnapshotInput): Promise<ContentSnapshotRecord>
  replace(workId: string, expectedSnapshotId: string, snapshot: WorkSnapshotInput): Promise<ContentSnapshotRecord>
  delete(workId: string, expectedSnapshotId: string, confirmedSlug: string): Promise<void>
}
export function createContentRepository(db: Database, retention = resolveRetention(process.env)): ContentRepository
```

All mutations use `db.transaction`. `replace` locks the work row, compares `currentSnapshotId`, parses the input, checks the hash, inserts `version + 1`, updates directory fields/pointer, then deletes snapshots older than the newest `retention` IDs. `delete` locks, compares both snapshot ID and slug, sets no intermediate public state, and deletes the work once.

- [ ] **Step 4: Run focused tests and commit**

```bash
pnpm eslint server/features/content tests/unit/content tests/integration/content.repository.test.ts
pnpm vitest run tests/unit/content/snapshot-hash.test.ts tests/integration/content.repository.test.ts
git add server/features/content tests/unit/content tests/integration/content.repository.test.ts
git commit -m "feat(content): add atomic snapshot operations"
```

---

### Task 6: Expose the protected snapshot CRUD API

**Files:**
- Create: `server/utils/content-api-auth.ts`
- Create: `server/utils/content-api-http.ts`
- Create: `server/api/content/works/index.get.ts`
- Create: `server/api/content/works/index.post.ts`
- Create: `server/api/content/works/[id].get.ts`
- Create: `server/api/content/works/[id].put.ts`
- Create: `server/api/content/works/[id].delete.ts`
- Create: `server/api/content/works/[id]/versions/index.get.ts`
- Create: `server/api/content/works/[id]/versions/[version].get.ts`
- Create: `tests/nuxt/content-api.test.ts`

- [ ] **Step 1: Write failing HTTP contract tests**

Mount all seven H3 handlers and assert:

```ts
expect((await fetch(url)).status).toBe(401)
expect((await fetch(url, { headers: bearer('wrong') })).status).toBe(401)
expect((await fetch(url, { headers: bearer(validKey) })).status).toBe(200)
```

Also cover missing server key (`503`), create (`201` + ETag), exact `If-Match`, rejection of weak/wildcard/stale validators (`412`), missing/wrong `X-Confirm-Work-Slug` (`409`), 1 MiB body limit (`413`), field-path validation (`422`), repository errors, and absence of `Access-Control-Allow-Origin` even when the request supplies an `Origin` header.

- [ ] **Step 2: Implement authentication and bounded HTTP helpers**

`requireContentApiKey(event, environment)` parses only `Authorization: Bearer ...`, hashes expected/received strings to equal-length SHA-256 buffers, and uses `timingSafeEqual`. `readSnapshotBody(event)` reads the raw body and delegates byte, depth, JSON, and Schema validation to `parseWorkSnapshotJson`.

Export exact precondition helpers:

```ts
export function requireExactSnapshotId(event: H3Event): string
export function requireConfirmedSlug(event: H3Event): string
export function setSnapshotEtag(event: H3Event, snapshotId: string): void
export function toContentHttpError(error: unknown): H3Error
```

`requireExactSnapshotId` accepts only `"revision-<uuid>"`; it rejects `*`, weak validators, lists, and missing headers.

- [ ] **Step 3: Implement thin route handlers**

Every route must call `requireContentApiKey` first, parse router params, then call one repository method. POST returns `201`; DELETE returns `204`; current/version reads and writes return `{ schemaVersion: 1, work, snapshot }`. Set `Cache-Control: no-store` on every protected response.

- [ ] **Step 4: Run focused HTTP checks and commit**

```bash
pnpm eslint server/api/content server/utils/content-api-auth.ts server/utils/content-api-http.ts tests/nuxt/content-api.test.ts
pnpm vitest run tests/nuxt/content-api.test.ts tests/integration/content.repository.test.ts tests/nuxt/public-graph-api.test.ts
pnpm typecheck
git add server/api/content server/utils/content-api-auth.ts server/utils/content-api-http.ts tests/nuxt/content-api.test.ts
git commit -m "feat(api): expose protected snapshot CRUD"
```

---

### Task 7: Add the deterministic `graph:data` CLI

**Files:**
- Create: `scripts/graph-data.ts`
- Create: `scripts/graph-data/environment.ts`
- Create: `scripts/graph-data/client.ts`
- Create: `scripts/graph-data/commands.ts`
- Create: `tests/unit/scripts/graph-data.test.ts`
- Modify: `package.json`, `pnpm-lock.yaml`, `.env.example`

- [ ] **Step 1: Write failing CLI policy tests**

Test argument parsing, `.env` precedence, local-host detection, remote write confirmation, ETag forwarding, JSON validation before fetch, and delete slug confirmation. Required assertions include:

```ts
expect(isLocalApiUrl('http://127.0.0.1:3000')).toBe(true)
expect(isLocalApiUrl('https://graphs.example.com')).toBe(false)
await expect(run(['create', '--file', file], remoteEnvironment)).rejects.toThrow('Remote writes require --confirm-write')
await expect(run(['delete', '--slug', 'three-body'], localEnvironment)).rejects.toThrow('--confirm three-body')
```

- [ ] **Step 2: Implement environment and HTTP client boundaries**

Use `RELATIONSHIP_API_BASE_URL` and `RELATIONSHIP_API_KEY`. Treat only `localhost`, `127.0.0.1`, and `::1` as local. The client exposes list/get/create/update/delete/versions and returns response ETags. It must never include the Bearer value in thrown errors.

- [ ] **Step 3: Implement commands and entry point**

Support exactly:

```text
validate --file <path>
list
get --slug <slug> [--version <n>] [--out <path>]
create --file <path> [--confirm-write]
update --slug <slug> --file <path> [--confirm-write]
delete --slug <slug> --confirm <slug>
versions --slug <slug>
```

`update` and `delete` resolve the work by slug, read the current ETag, and send it automatically. `validate` calls `parseWorkSnapshotJson`, then prints normalized counts and SHA-256 without contacting the API. Add:

```json
"graph:data": "tsx scripts/graph-data.ts"
```

Update `.env.example` with the base URL, high-entropy API key, and optional retention setting; remove every Better Auth/admin variable.

- [ ] **Step 4: Run the CLI tests and a local validation smoke check**

```bash
pnpm eslint scripts tests/unit/scripts/graph-data.test.ts
pnpm vitest run tests/unit/scripts/graph-data.test.ts tests/unit/graph/work-snapshot-schema.test.ts
pnpm graph:data validate --file tests/fixtures/e2e-content-v1.json
```

If the E2E fixture does not exist yet, create it in this task from `fictionalSnapshot` with two factions, three characters, two relationships, two sources, two evidence links, and empty layouts.

- [ ] **Step 5: Commit**

```bash
git add scripts tests/unit/scripts package.json pnpm-lock.yaml .env.example tests/fixtures/e2e-content-v1.json
git commit -m "feat(cli): manage graph snapshots"
```

---

### Task 8: Prove CLI-to-Cytoscape rendering in a real browser

**Files:**
- Modify: `app/components/relationship/RelationshipGraph.client.vue`
- Modify: `tests/nuxt/relationship-graph.test.ts`
- Modify: `tests/e2e/global-setup.ts`, `tests/e2e/global-teardown.ts`, `tests/e2e/test-database.ts`
- Modify: `playwright.config.ts`, `tests/e2e/public-graph.spec.ts`
- Create: `tests/fixtures/e2e-content-v2.json`
- Create: `tests/e2e/content-crud.spec.ts`

- [ ] **Step 1: Add a failing component assertion for real core counts**

After mocked Cytoscape initialization, assert the graph container exposes counts sourced from `graphCore`:

```ts
expect(wrapper.get('[data-relationship-graph]').attributes('data-node-count')).toBe('3')
expect(wrapper.get('[data-relationship-graph]').attributes('data-edge-count')).toBe('2')
```

- [ ] **Step 2: Expose read-only render diagnostics**

Add `nodeCount` and `edgeCount` refs, synchronize them after initialization and `replaceElements()`, and bind `data-node-count` / `data-edge-count` to the container. Counts must come from `core.nodes().length` and `core.edges().length`, not input arrays.

- [ ] **Step 3: Rewrite E2E database setup for JSONB snapshots**

Remove all administrator/session setup. Seed the existing public fixture using `works` plus one `work_snapshots.payload`. Set `RELATIONSHIP_API_KEY=e2e-only-content-key-at-least-32-characters` in Playwright's web server environment. Cleanup deletes only the two explicit E2E work IDs.

- [ ] **Step 4: Add the desktop-only CRUD/render scenario**

The test invokes `pnpm graph:data create` with V1, opens the public page, and asserts `data-node-count="3"`, `data-edge-count="2"`, faction/list/detail behavior, and automatic layout without saved coordinates. It then invokes update with V2, verifies a new graph ETag and added node/edge counts, invokes permanent delete with slug confirmation, and verifies the public URL returns the missing-work state. Skip this mutation scenario unless `testInfo.project.name === 'chromium-desktop'`.

- [ ] **Step 5: Run focused component and browser verification**

```bash
pnpm eslint app/components/relationship/RelationshipGraph.client.vue tests/nuxt/relationship-graph.test.ts tests/e2e playwright.config.ts
pnpm vitest run tests/nuxt/relationship-graph.test.ts tests/nuxt/public-graph-page.test.ts
pnpm test:e2e --project=chromium-desktop tests/e2e/content-crud.spec.ts tests/e2e/public-graph.spec.ts
```

Expected: CLI create/update/delete succeeds; real Cytoscape counts and public interaction assertions pass.

- [ ] **Step 6: Commit**

```bash
git add app/components/relationship/RelationshipGraph.client.vue tests/nuxt/relationship-graph.test.ts tests/e2e tests/fixtures/e2e-content-v2.json playwright.config.ts
git commit -m "test(e2e): prove snapshot rendering closure"
```

---

### Task 9: Package the repository-local Codex Skill

**Files:**
- Create: `.agents/skills/work-graph-data/SKILL.md`
- Create: `.agents/skills/work-graph-data/references/snapshot-contract.md`
- Create: `.agents/skills/work-graph-data/references/research-policy.md`
- Create: `.agents/skills/work-graph-data/assets/example-snapshot.json`
- Create: `tests/setup/work-graph-skill.test.ts`

- [ ] **Step 1: Invoke the required skill-authoring workflow**

Use the available `skill-creator` skill before creating these files. Keep the package repository-local and focused on this project's CLI; do not add an app-side AI SDK or model dependency.

- [ ] **Step 2: Write a failing package smoke test**

Read `SKILL.md` and assert valid frontmatter, all seven CLI commands, the two environment variable names, stable-key preservation on update, source/evidence requirements, remote confirmation, and permanent-delete confirmation. Parse the example asset with `workSnapshotInputSchema`.

- [ ] **Step 3: Write the Skill and references**

The workflow must instruct Codex to identify the exact adaptation, browse primary or reputable sources, store short excerpts only, generate stable domain keys, retain existing keys during updates, validate before writes, show remote summaries, and verify the public graph after writes. Generated snapshots use a `mktemp -d` directory: delete that exact directory after success and print its path after failure for diagnosis. The Skill must explicitly forbid direct database access, Cytoscape elements in generated data, secrets in files/logs, blind stale retries, and unconfirmed deletion.

- [ ] **Step 4: Validate the package**

```bash
pnpm vitest run tests/setup/work-graph-skill.test.ts tests/unit/graph/work-snapshot-schema.test.ts
pnpm graph:data validate --file .agents/skills/work-graph-data/assets/example-snapshot.json
```

Then use the Skill against the local API to research and create a bounded `Pride and Prejudice` graph with eight principal characters and source-backed relationships. Confirm the public page parses and draws it; do not perform this live-search smoke test in CI.

- [ ] **Step 5: Commit**

```bash
git add .agents/skills/work-graph-data tests/setup/work-graph-skill.test.ts
git commit -m "feat(skill): generate relationship graph data"
```

---

### Task 10: Remove obsolete documentation and run final quality gates

**Files:**
- Rewrite: `README.md`, `docs/DEVELOPMENT_STATUS.md`
- Delete: obsolete specs/plans dated 2026-07-20 and 2026-07-21 under `docs/superpowers/**`
- Preserve: `docs/superpowers/specs/2026-07-22-skill-driven-graph-data-design.md`
- Preserve: `docs/superpowers/plans/2026-07-22-skill-driven-graph-data-plan.md`

- [ ] **Step 1: Rewrite operational documentation**

README must describe only the public graph, two-table snapshots, content API, CLI, Skill, API Key, local/remote confirmation, permanent deletion, and current commands. Development status must report the new closure and remove every planned admin/form/AI-pipeline item.

- [ ] **Step 2: Delete obsolete architecture history**

Delete all earlier spec/plan files that describe admin, Better Auth, JSON import, draft review, publication, GraphPatch, or the previous README rollout. Keep only the approved 2026-07-22 design and this plan.

- [ ] **Step 3: Audit code cleanliness**

Run:

```bash
rg -n "better-auth|requireAdmin|admin:create|/api/admin|/admin/login|draft|reviewStatus|GraphPatch" app server scripts tests package.json README.md docs/DEVELOPMENT_STATUS.md
rg -n "@tiptap|@takumi-rs|better-auth" package.json pnpm-lock.yaml
git status --short
```

Expected: no obsolete runtime/dependency matches. Git status may show only this task's intended files plus the user's pre-existing `.gitignore` modification.

- [ ] **Step 4: Run final verification**

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

Expected: every full gate passes; Playwright passes public desktop/tablet/mobile scenarios and runs the mutating content closure once on desktop.

- [ ] **Step 5: Commit documentation and cleanup**

```bash
git add README.md docs package.json pnpm-lock.yaml .env.example
git commit -m "docs: document skill-driven graph workflow"
```

Do not stage `.gitignore`. After the commit, run `git status --short` and report any remaining user-owned change without modifying it.
