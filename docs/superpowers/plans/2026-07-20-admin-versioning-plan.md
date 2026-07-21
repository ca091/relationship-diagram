# Admin Versioning and Publishing Implementation Plan

> **Superseded:** The reviewed 2026-07-21 design replaces this plan with `2026-07-21-admin-foundation-plan.md`, `2026-07-21-revision-import-plan.md`, and `2026-07-21-admin-workspace-plan.md`. Keep this file only as historical context.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add authenticated manual content production, immutable revision snapshots, evidence-backed editing, graph layout preview, validation, diff and atomic publishing.

**Architecture:** Better Auth protects every admin page and endpoint. Revision services own clone, edit, validate, diff and publish operations; pages call these services through resource-oriented Nuxt APIs. Published rows remain immutable, and every draft carries `baseRevisionId` for optimistic conflict detection.

**Tech Stack:** Nuxt 4, Nuxt UI 4, Better Auth, PostgreSQL, Drizzle ORM, Zod, Cytoscape.js, Vitest, Nuxt Test Utils, Playwright

---

**Depends on:** completion of `2026-07-20-foundation-public-graph-plan.md`

## File map

```text
app/
  middleware/admin.ts
  pages/admin/login.vue
  pages/admin/works/index.vue
  pages/admin/works/new.vue
  pages/admin/works/[id]/revisions/[revisionId].vue
  components/admin/
    RevisionEditor.vue
    FactionEditor.vue
    CharacterEditor.vue
    RelationshipEditor.vue
    EvidenceEditor.vue
    RevisionDiff.vue
    PublishChecklist.vue
    LayoutEditor.client.vue
server/
  auth/auth.ts
  api/auth/[...all].ts
  middleware/admin-auth.ts
  utils/rate-limit.ts
  database/schema.ts
  features/revisions/
    revision.repository.ts
    revision.service.ts
    revision-diff.ts
    revision-validation.ts
  api/admin/works/**
tests/
  unit/revisions/*.test.ts
  integration/revision-publishing.test.ts
  nuxt/admin-auth.test.ts
  nuxt/revision-editor.test.ts
  e2e/admin-versioning.spec.ts
```

### Task 1: Configure Better Auth and administrator bootstrap

**Files:**
- Modify: `package.json`
- Modify: `server/database/schema.ts`
- Create: `server/auth/auth.ts`
- Create: `server/api/auth/[...all].ts`
- Create: `scripts/create-admin.ts`
- Modify: `.env.example`
- Create: `tests/nuxt/admin-auth.test.ts`

- [ ] **Step 1: Install authentication packages**

Run: `pnpm add better-auth @better-auth/drizzle-adapter`

Expected: packages install successfully.

- [ ] **Step 2: Write failing auth route tests**

Assert invalid credentials return 401, a valid administrator receives a session, and registration is unavailable.

- [ ] **Step 3: Define auth and role schema**

Add Better Auth generated tables through Drizzle and add a non-null `role` field with allowed value `admin` for project users. Configure email/password sign-in and disable sign-up after bootstrap.

```ts
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: 'pg' }),
  emailAndPassword: { enabled: true, disableSignUp: true },
  secret: runtimeConfig.authSecret
})
```

- [ ] **Step 4: Mount the Nuxt handler and add bootstrap script**

The script accepts email and password from command arguments, hashes through Better Auth APIs, creates one user, and sets `role='admin'`; it must refuse to print the password.

- [ ] **Step 5: Run migrations and tests**

Run: `pnpm db:generate && DATABASE_URL=postgres://postgres:postgres@localhost:5432/relationship_diagram pnpm db:migrate && pnpm test -- tests/nuxt/admin-auth.test.ts`

Expected: auth tests PASS and public registration remains disabled.

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-lock.yaml server/auth server/api/auth server/database/schema.ts scripts/create-admin.ts .env.example tests/nuxt/admin-auth.test.ts drizzle
git commit -m "feat(auth): add administrator sessions"
```

### Task 2: Protect admin pages and APIs

**Files:**
- Create: `server/utils/require-admin.ts`
- Create: `server/utils/rate-limit.ts`
- Modify: `server/database/schema.ts`
- Create: `app/middleware/admin.ts`
- Create: `app/pages/admin/login.vue`
- Create: `tests/nuxt/admin-authorization.test.ts`

- [ ] **Step 1: Write failing authorization tests**

Test unauthenticated admin API requests return 401, authenticated non-admin requests return 403, admin requests proceed, and `/admin/works` redirects to `/admin/login` without a session.

- [ ] **Step 2: Implement the server guard**

```ts
export async function requireAdmin(event: H3Event) {
  const session = await auth.api.getSession({ headers: event.headers })
  if (!session) throw createError({ statusCode: 401 })
  if (session.user.role !== 'admin') throw createError({ statusCode: 403 })
  return session
}
```

- [ ] **Step 3: Implement route middleware and login UI**

Use Better Auth's client to sign in. Preserve an internal `redirect` query only after validating it begins with `/admin/`; otherwise redirect to `/admin/works`.

- [ ] **Step 4: Add PostgreSQL-backed rate limiting**

Add a `rateLimitBuckets` table keyed by bucket and window start. Implement `consumeRateLimit({ key, limit, windowSeconds })` with an atomic PostgreSQL upsert so limits work across multiple Serverless instances. Apply separate buckets to login and later publish/AI routes; return HTTP 429 with `Retry-After` when exhausted.

- [ ] **Step 5: Run tests**

Run: `pnpm test -- tests/nuxt/admin-authorization.test.ts`

Expected: all authorization cases PASS.

- [ ] **Step 6: Commit**

```bash
git add server/utils/require-admin.ts server/utils/rate-limit.ts server/database/schema.ts app/middleware/admin.ts app/pages/admin/login.vue tests/nuxt/admin-authorization.test.ts drizzle
git commit -m "feat(admin): protect management routes"
```

### Task 3: Implement immutable revision lifecycle

**Files:**
- Create: `server/features/revisions/revision.repository.ts`
- Create: `server/features/revisions/revision.service.ts`
- Create: `server/features/revisions/revision-diff.ts`
- Create: `tests/unit/revisions/revision-diff.test.ts`
- Create: `tests/integration/revision-publishing.test.ts`

- [ ] **Step 1: Write failing diff and publishing tests**

Test stable-key add/update/remove detection, draft snapshot cloning, published-row mutation rejection, base revision conflict, and atomic pointer switching.

```ts
expect(diffRevisions(v1, v2)).toEqual({
  characters: { added: ['new-person'], updated: ['hero'], removed: [] },
  relationships: { added: ['hero:friend:new-person'], updated: [], removed: [] }
})
```

- [ ] **Step 2: Verify failure**

Run: `pnpm test -- tests/unit/revisions tests/integration/revision-publishing.test.ts`

Expected: FAIL because lifecycle services are missing.

- [ ] **Step 3: Implement clone and diff**

Clone factions, characters, relationships and layouts into a new draft transaction. Preserve stable keys but generate new row IDs. Task 4 extends the same transaction to sources and evidence once those tables exist.

- [ ] **Step 4: Implement atomic publish**

```ts
await db.transaction(async (tx) => {
  const work = await lockWork(tx, workId)
  if (draft.baseRevisionId !== work.currentPublishedRevisionId) throw new RevisionConflictError()
  await assertPublishable(tx, draft.id)
  await markRevisionPublished(tx, draft.id)
  await setCurrentPublishedRevision(tx, workId, draft.id)
})
```

- [ ] **Step 5: Run tests**

Expected: all revision tests PASS, including rollback when pointer update fails.

- [ ] **Step 6: Commit**

```bash
git add server/features/revisions tests/unit/revisions tests/integration/revision-publishing.test.ts
git commit -m "feat(revisions): add immutable publishing lifecycle"
```

### Task 4: Add evidence and publish validation

**Files:**
- Modify: `server/database/schema.ts`
- Modify: `server/features/revisions/revision.repository.ts`
- Modify: `server/features/revisions/revision.service.ts`
- Create: `server/features/revisions/revision-validation.ts`
- Create: `tests/unit/revisions/revision-validation.test.ts`

- [ ] **Step 1: Write failing validation tests**

Cover duplicate stable keys, orphan edges, invalid story ranges, out-of-range reveal units, missing evidence on AI-created relations, unreviewed items and missing saved layout positions.

- [ ] **Step 2: Add sources and evidence schema**

Create `sources` and `evidenceLinks` tables. Store URL, title, domain, retrievedAt, short excerpt, target kind and target stable key; never store full page HTML.

Extend draft cloning to copy sources first and evidence links second, rewriting their row foreign keys while retaining target stable keys.

- [ ] **Step 3: Implement structured validation output**

```ts
export interface PublishIssue {
  code: string
  severity: 'blocking' | 'warning'
  entityKey?: string
  message: string
}
```

`validateRevision()` returns all issues in one pass so the UI can fix them without repeated publish attempts.

- [ ] **Step 4: Run tests and migration**

Run: `pnpm db:generate && pnpm test -- tests/unit/revisions/revision-validation.test.ts`

Expected: all validation cases PASS.

- [ ] **Step 5: Commit**

```bash
git add server/database/schema.ts server/features/revisions/revision-validation.ts tests/unit/revisions/revision-validation.test.ts drizzle
git commit -m "feat(revisions): validate evidence-backed snapshots"
```

### Task 5: Expose resource-oriented admin APIs

**Files:**
- Create: `server/api/admin/works/index.get.ts`
- Create: `server/api/admin/works/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId].get.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId].patch.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/diff.get.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/validate.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/publish.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/characters/[key].patch.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/relationships/[key].patch.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/factions/[key].patch.ts`
- Create: `tests/nuxt/admin-revision-api.test.ts`

- [ ] **Step 1: Write failing API tests**

Assert every endpoint calls `requireAdmin`, parses input with Zod, rejects writes to published revisions, returns 409 for stale base revisions, applies the publish rate limit and returns complete issue lists from validation.

- [ ] **Step 2: Implement schemas and handlers**

Handlers contain only authentication, input parsing, service calls and HTTP mapping. Put mutation rules in `revision.service.ts`.

- [ ] **Step 3: Run tests**

Run: `pnpm test -- tests/nuxt/admin-revision-api.test.ts`

Expected: all endpoint tests PASS.

- [ ] **Step 4: Commit**

```bash
git add server/api/admin/works tests/nuxt/admin-revision-api.test.ts
git commit -m "feat(admin): add revision management APIs"
```

### Task 6: Build the work list and revision editor

**Files:**
- Create: `app/pages/admin/works/index.vue`
- Create: `app/pages/admin/works/new.vue`
- Create: `app/pages/admin/works/[id]/revisions/[revisionId].vue`
- Create: `app/components/admin/RevisionEditor.vue`
- Create: `app/components/admin/FactionEditor.vue`
- Create: `app/components/admin/CharacterEditor.vue`
- Create: `app/components/admin/RelationshipEditor.vue`
- Create: `app/components/admin/EvidenceEditor.vue`
- Create: `tests/nuxt/revision-editor.test.ts`

- [ ] **Step 1: Write failing editor tests**

Test work status display, draft-only fields, faction editing, stable-key preservation, relationship endpoint selectors, evidence URL display, dirty-state warning and API validation errors next to fields.

- [ ] **Step 2: Build small focused editors**

Each child editor accepts one typed model and emits a complete validated patch. The page owns save status and navigation; child editors do not call APIs directly.

- [ ] **Step 3: Add accessible create and edit forms**

Use Nuxt UI form components with explicit labels. Manual work creation produces an empty draft revision, not a published work.

- [ ] **Step 4: Run component tests and build**

Run: `pnpm test -- tests/nuxt/revision-editor.test.ts && pnpm build`

Expected: tests PASS and the protected pages compile.

- [ ] **Step 5: Commit**

```bash
git add app/pages/admin app/components/admin tests/nuxt/revision-editor.test.ts
git commit -m "feat(admin): add revision editing workspace"
```

### Task 7: Add layout preview, diff and publishing UI

**Files:**
- Create: `app/components/admin/LayoutEditor.client.vue`
- Create: `app/components/admin/RevisionDiff.vue`
- Create: `app/components/admin/PublishChecklist.vue`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/layout.put.ts`
- Create: `tests/e2e/admin-versioning.spec.ts`

- [ ] **Step 1: Write failing layout and publishing tests**

Assert layout coordinates are saved by character stable key, missing nodes block publishing, version diff counts are correct, and the publish button remains disabled while blocking issues exist.

- [ ] **Step 2: Implement layout persistence**

Read positions with:

```ts
const positions = Object.fromEntries(
  cy.nodes('[kind = "character"]').map(node => [
    String(node.data('characterKey')),
    node.position()
  ])
)
```

Send only finite `{x,y}` pairs keyed by stable key. Never persist selected/muted classes or viewport state.

- [ ] **Step 3: Implement diff and checklist**

Render added/updated/removed counts plus issue severity. Publishing requires a fresh validation response and a confirmation modal naming the target version.

- [ ] **Step 4: Add E2E flow**

The test logs in, creates a work, adds three characters and two relations, adds evidence, previews and saves layout, publishes V1, clones V2, edits one relation, publishes V2, then confirms the public page serves V2 while V1 remains queryable to administrators.

- [ ] **Step 5: Verify the phase**

Run: `pnpm test && pnpm test:e2e && pnpm build`

Expected: all tests and build PASS.

- [ ] **Step 6: Commit**

```bash
git add app/components/admin server/api/admin/works tests/e2e/admin-versioning.spec.ts
git commit -m "feat(admin): preview and publish graph revisions"
```

## Phase completion gate

Verify published revisions are immutable at repository and API levels, an administrator can manually produce V1 and V2 end-to-end, and public APIs atomically switch versions. Do not start AI generation until this manual content lifecycle is reliable.
