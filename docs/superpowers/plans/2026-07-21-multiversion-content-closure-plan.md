# Multi-Version Content Closure Implementation Plan

**Status:** V1/V2 JSON workflow delivered; focused form and visual-layout editors remain.

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` or `superpowers:executing-plans` to implement this plan task-by-task. Do not create a worktree for this repository; execute on the current local branch. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a complete linear V1/V2 content workflow: an administrator creates a work, imports and reviews V1, publishes it, clones an immutable V2 draft, edits and publishes V2, inspects V1 history, and confirms the public graph switches atomically to V2.

**Architecture:** Each task is a vertical slice across PostgreSQL, domain services, authenticated Nitro APIs, Nuxt UI, and focused tests. A work has one current published revision and at most one active `draft`/`review` revision. Mutations use optimistic `contentVersion`; publishing locks the work, revalidates the exact snapshot and warning acknowledgements, archives the old revision, and moves the public pointer in one transaction.

**Tech Stack:** Nuxt 4, Vue 3, Nuxt UI 4, TypeScript 6, Zod 4, PostgreSQL, Drizzle ORM, Cytoscape.js, Vitest, Nuxt Test Utils, Playwright

---

**Design:** `docs/superpowers/specs/2026-07-21-admin-content-operations-design.md`

**Detailed references:** `2026-07-21-revision-import-plan.md` and `2026-07-21-admin-workspace-plan.md`. This plan supersedes their backend-first execution order.

## Implementation progress — 2026-07-22

- Complete: Slice 1 V1 create/import/validate/review/publish browser workflow.
- Complete: Slice 3 full-snapshot V2 clone, metadata isolation, history, server Diff, immutable V1 and atomic V2 public switch.
- Complete: migration, authorization, optimistic/base conflict handling, rollback coverage and desktop V1→V2 E2E.
- Remaining: Slice 2 per-resource form/evidence editors, visual dual-layout editor and dirty-navigation guard.
- Remaining: Slice 4 final operational rehearsal and AI-only follow-up documentation.

## Verification cadence

Use incremental checks during implementation:

- Changed TypeScript/Vue files: `pnpm exec eslint <changed-files>`.
- Focused unit/integration/Nuxt tests: `pnpm exec vitest run <test-files>`.
- `pnpm typecheck` only at each task boundary.
- Full `pnpm lint && pnpm typecheck && pnpm test && pnpm build` only at each slice gate.
- Playwright only for the browser workflow introduced by that slice; run the full E2E suite at final closure.

Never include `.gitignore` in task commits; its existing modification belongs to the user.

## File map

```text
server/database/schema.ts                              Linear-revision constraints and managed fields
server/features/revisions/revision.schema.ts           Shared DTO and mutation contracts
server/features/revisions/revision.repository.ts       Transactional snapshot persistence
server/features/revisions/revision-diff.ts             Stable-key snapshot comparison
server/features/revisions/revision-validation.ts       Blocking/warning issue generation
server/features/revisions/revision.service.ts          Create, clone, edit, validate and publish lifecycle
server/features/import/import.schema.ts                Bounded target-snapshot contract
server/features/import/import-normalizer.ts            Canonical normalization and preview hashing
server/features/import/import.service.ts               No-write preview and atomic replacement
server/api/admin/works/**                               Authenticated resource endpoints
server/utils/admin-error.ts                             Domain-to-HTTP error mapping
app/pages/admin/works/**                                Catalogue, creation and revision workspace
app/components/admin/**                                 Import, editing, layout, Diff and publish UI
app/composables/useAdminRevision.ts                     Version-aware remote mutation coordinator
app/composables/useDirtyNavigation.ts                   Unsaved local form protection
tests/unit/revisions/**                                 Contracts, Diff and validation
tests/unit/import/**                                    Bounds, normalization and hashes
tests/integration/revision-*.test.ts                    PostgreSQL lifecycle, rollback and immutability
tests/nuxt/admin-*.test.ts                              API and page behavior
tests/e2e/admin-versioning.spec.ts                      Complete V1/V2 browser closure
```

## Slice 1: Publish V1 from the browser

### Task 1: Add linear-revision persistence and shared contracts

**Files:**
- Modify: `server/database/schema.ts`
- Create: `server/features/revisions/revision.schema.ts`
- Create: `tests/unit/revisions/revision-schema.test.ts`
- Create: `tests/integration/managed-content-schema.test.ts`
- Create: generated `drizzle/0003_*.sql` and metadata

- [ ] **Step 1: Write failing contract and database tests**

Assert positive `contentVersion`, optional work metadata bounds, `manual | ai` origin, review state, unique evidence targets, and the partial uniqueness rule allowing at most one active `draft`/`review` per work.

```ts
expect(contentOriginSchema.options).toEqual(['manual', 'ai'])
expect(reviewStatusSchema.options).toEqual(['confirmed', 'needs_review', 'rejected'])
await expect(insertSecondActiveRevision()).rejects.toThrow()
```

- [ ] **Step 2: Confirm focused failure**

Run: `pnpm exec vitest run tests/unit/revisions/revision-schema.test.ts tests/integration/managed-content-schema.test.ts`

Expected: FAIL because the fields, evidence tables and active-revision index do not exist.

- [ ] **Step 3: Extend the schema**

Add work metadata; `contentVersion` and `updatedAt`; entity provenance; `sources`; and `evidenceLinks`. Add a partial unique index on `workRevisions.workId` where status is `draft` or `review`. Keep `(workId, version)` unique and version positive.

```ts
uniqueIndex('work_revisions_one_active_per_work')
  .on(table.workId)
  .where(sql`${table.status} in ('draft', 'review')`)
```

- [ ] **Step 4: Define shared Zod contracts**

Export work creation, revision snapshot, entity mutation, layout, evidence, route parameter, `contentVersion`, validation result, and publish body schemas from `revision.schema.ts`. Stable keys are accepted only on creation; update schemas omit them.

- [ ] **Step 5: Generate and apply the migration**

Run: `pnpm db:generate && pnpm db:migrate`

Expected: one migration is generated and applies without altering existing public revisions.

- [ ] **Step 6: Run the task boundary**

Run:

```bash
pnpm exec eslint server/database/schema.ts server/features/revisions/revision.schema.ts tests/unit/revisions/revision-schema.test.ts tests/integration/managed-content-schema.test.ts
pnpm exec vitest run tests/unit/revisions/revision-schema.test.ts tests/integration/managed-content-schema.test.ts
pnpm typecheck
```

Expected: all commands exit 0.

### Task 2: Implement V1 creation, import preview and atomic import commit

**Files:**
- Create: `server/features/revisions/revision.repository.ts`
- Create: `server/features/revisions/revision-diff.ts`
- Create: `server/features/revisions/revision.service.ts`
- Create: `server/features/import/import.schema.ts`
- Create: `server/features/import/import-normalizer.ts`
- Create: `server/features/import/import.service.ts`
- Create: `tests/unit/revisions/revision-diff.test.ts`
- Create: `tests/unit/import/import-schema.test.ts`
- Create: `tests/unit/import/import-normalizer.test.ts`
- Create: `tests/integration/revision-import.test.ts`

- [ ] **Step 1: Write failing domain tests**

Cover empty-work creation with V1 draft and `baseRevisionId: null`, duplicate active draft rejection, deterministic stable-key Diff, 1 MiB input limit, 200 characters, 2,000 relationships, 2,000 sources, 5,000 evidence links, plain-text rejection of `<`/`>`, preview without writes, stale commit rejection and rollback.

- [ ] **Step 2: Confirm focused failure**

Run: `pnpm exec vitest run tests/unit/revisions/revision-diff.test.ts tests/unit/import tests/integration/revision-import.test.ts`

Expected: FAIL because revision/import services are absent.

- [ ] **Step 3: Implement repository transactions and stable Diff**

Repository methods receive a database/transaction dependency. Every mutation locks the revision, rejects `published`/`archived`, checks the supplied `contentVersion`, writes the full change and increments the version once. Diff compares editable values by stable key, ignores row IDs/timestamps, and sorts keys.

- [ ] **Step 4: Implement bounded target-snapshot import**

Normalize trimmed strings, aliases, source URLs and explicit ordering. Preview returns the normalized target, exact additions/updates/removals, issues, `contentVersion`, and lowercase SHA-256 `previewHash` without writing.

```ts
interface ImportPreview {
  revisionId: string
  contentVersion: number
  previewHash: string
  normalized: ImportSnapshot
  diff: RevisionDiff
  issues: readonly PublishIssue[]
}
```

Commit reparses the submitted snapshot, verifies the hash and version, atomically replaces all mutable snapshot collections, then increments `contentVersion` once.

- [ ] **Step 5: Run incremental checks and the task boundary**

Run focused ESLint on the new files, then:

```bash
pnpm exec vitest run tests/unit/revisions/revision-diff.test.ts tests/unit/import tests/integration/revision-import.test.ts
pnpm typecheck
```

Expected: deterministic preview, no-write, conflict and rollback tests pass.

### Task 3: Validate and atomically publish V1

**Files:**
- Create: `server/features/revisions/revision-validation.ts`
- Modify: `server/features/revisions/revision.service.ts`
- Create: `tests/unit/revisions/revision-validation.test.ts`
- Create: `tests/integration/revision-publishing.test.ts`

- [ ] **Step 1: Write failing validation/publish tests**

Cover duplicate/dangling keys, story ranges, both layouts containing every character exactly once, unknown layout keys, AI review/evidence blockers, manual missing-evidence warning, warning acknowledgement, stale content/base conflicts and transaction rollback.

```ts
expect(validateRevision(manualWithoutEvidence)).toContainEqual(expect.objectContaining({
  id: 'relationship.missing_evidence:relationship:hero:friend:guide',
  severity: 'warning'
}))
```

- [ ] **Step 2: Implement complete structured validation**

Return every issue in one pass with stable IDs. Validation returns the exact `revisionId` and `contentVersion`; any successful mutation invalidates that result at the caller.

- [ ] **Step 3: Implement the publish transaction**

Lock the work and draft; check `contentVersion`; require `baseRevisionId === currentPublishedRevisionId` (both null for the first publish); rerun validation; require all warning IDs; archive the prior published revision when present; publish the draft and update the pointer atomically.

- [ ] **Step 4: Run task checks**

Run:

```bash
pnpm exec eslint server/features/revisions/revision-validation.ts server/features/revisions/revision.service.ts tests/unit/revisions/revision-validation.test.ts tests/integration/revision-publishing.test.ts
pnpm exec vitest run tests/unit/revisions/revision-validation.test.ts tests/integration/revision-publishing.test.ts
pnpm typecheck
```

Expected: validation, acknowledgement, first publish, conflict, immutability and rollback cases pass.

### Task 4: Expose the minimal V1 admin API

**Files:**
- Create: `server/api/admin/works/index.get.ts`
- Create: `server/api/admin/works/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId].get.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/import/preview.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/import/commit.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/validate.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/publish.post.ts`
- Create: `server/utils/admin-error.ts`
- Create: `tests/nuxt/admin-revision-api.test.ts`

- [ ] **Step 1: Write failing HTTP tests**

Assert `401` without an admin, `400` for malformed input, `404` for missing resources, `409` for immutable/stale state, `422` for validation or missing warning acknowledgement, `429` for import/validate/publish rate limits, and sanitized `500` responses.

- [ ] **Step 2: Implement thin authenticated handlers**

Every handler calls `requireAdmin`, parses params/body through shared schemas, invokes one service, and maps typed domain errors. Route files contain no SQL or duplicated validation. Apply body-size checks before JSON parsing and separate rate-limit buckets for import, validate and publish.

- [ ] **Step 3: Run task checks**

Run focused ESLint, then:

```bash
pnpm exec vitest run tests/nuxt/admin-revision-api.test.ts tests/integration/revision-import.test.ts tests/integration/revision-publishing.test.ts
pnpm typecheck
```

Expected: all HTTP semantics and authorization boundaries pass.

### Task 5: Build the V1 catalogue, creation and import/publish workspace

**Files:**
- Create: `app/pages/admin/works/index.vue`
- Create: `app/pages/admin/works/new.vue`
- Create: `app/pages/admin/works/[id]/revisions/[revisionId].vue`
- Create: `app/components/admin/import/ImportPreview.vue`
- Create: `app/components/admin/import/ImportIssues.vue`
- Create: `app/components/admin/PublishChecklist.vue`
- Create: `app/composables/useAdminRevision.ts`
- Create: `tests/nuxt/admin-work-list.test.ts`
- Create: `tests/nuxt/import-workspace.test.ts`
- Create: `tests/nuxt/layout-publish.test.ts`

- [ ] **Step 1: Write failing page tests**

Cover middleware, loading/error/empty states, create redirect, paste/file import, client 1 MiB rejection, exact removal confirmation, warning acknowledgement, stale-version refresh, publish disablement and successful public redirect.

- [ ] **Step 2: Build a task-oriented catalogue and empty-work form**

The list shows “当前发布 / 编辑中草稿 / 历史版本” rather than exposing revision jargon. Creation posts parsed title, slug, unit type and total units and redirects to the V1 workspace.

- [ ] **Step 3: Build the minimal V1 workspace**

`useAdminRevision` owns the remote DTO and current `contentVersion`. Import preview stays in memory; commit resends the original JSON, preview hash and preview version. The publish checklist trusts server issue severity, requires every warning checkbox, and clears validation after every mutation.

- [ ] **Step 4: Run task checks**

Run focused ESLint, then:

```bash
pnpm exec vitest run tests/nuxt/admin-work-list.test.ts tests/nuxt/import-workspace.test.ts tests/nuxt/layout-publish.test.ts
pnpm typecheck
```

Expected: the browser-facing V1 workflow passes component tests.

### Slice 1 gate

- [ ] Add `tests/e2e/admin-versioning.spec.ts` with the login → create → import fixture with complete dual layouts → validate → acknowledge warnings → publish V1 → public V1 assertions path.
- [ ] Run `pnpm exec playwright test tests/e2e/admin-versioning.spec.ts --project=desktop`.
- [ ] Run `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
- [ ] Commit Slice 1 in reviewable task-sized commits; never stage `.gitignore`.

## Slice 2: Complete the editing and review workspace

### Task 6: Add version-protected resource editing

**Files:**
- Extend: `server/features/revisions/revision.schema.ts`
- Extend: `server/features/revisions/revision.repository.ts`
- Extend: `server/features/revisions/revision.service.ts`
- Create: resource CRUD routes under `server/api/admin/works/[id]/revisions/[revisionId]/`
- Extend: `tests/nuxt/admin-revision-api.test.ts`
- Extend: `tests/integration/revision-publishing.test.ts`

- [ ] Write failing cases for work metadata, faction, character, relationship, source, evidence and layout create/update/delete operations.
- [ ] Require `contentVersion` on every write; keep stable keys immutable; validate cross-revision references; increment once per successful transaction.
- [ ] Add `PUT layouts/[mode]`, saving finite character coordinates only.
- [ ] Run focused API/integration tests and changed-file ESLint; run `pnpm typecheck` at the boundary.

### Task 7: Add focused editors, evidence, dual layouts and Diff

**Files:**
- Create: `app/components/admin/editors/WorkEditor.vue`
- Create: `app/components/admin/editors/FactionEditor.vue`
- Create: `app/components/admin/editors/CharacterEditor.vue`
- Create: `app/components/admin/editors/RelationshipEditor.vue`
- Create: `app/components/admin/editors/EvidenceEditor.vue`
- Create: `app/components/admin/LayoutEditor.client.vue`
- Create: `app/components/admin/RevisionDiff.vue`
- Create: `app/composables/useDirtyNavigation.ts`
- Extend: revision workspace page and composable
- Create: `tests/nuxt/revision-editor.test.ts`
- Create: `tests/nuxt/evidence-editor.test.ts`
- Extend: `tests/nuxt/layout-publish.test.ts`

- [ ] Write failing component contracts before each editor. Editors receive typed props and emit parsed `save/delete/cancel` events; they never call `$fetch`.
- [ ] Map server issue paths to the relevant editor. Preserve unsaved local form state on `409`, refetch remote content, and explain that the local change was not applied.
- [ ] Save `faction` and `free` positions independently. Never persist viewport, selections, CSS state or faction compound coordinates.
- [ ] Render server-owned stable-key Diff groups and issue links; never recompute severity client-side.
- [ ] Run focused component tests after each component, changed-file ESLint, then `pnpm typecheck` at the task boundary.

### Slice 2 gate

- [ ] Extend the desktop E2E path to edit one relationship, attach/remove evidence, save both layouts, view Diff and publish after explicit warning review.
- [ ] Add a 360×800 mobile project assertion for import issues and the publish checklist.
- [ ] Run the changed E2E spec, then `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.

## Slice 3: Clone, inspect and publish V2

### Task 8: Clone the full published snapshot and expose history

**Files:**
- Extend: `server/features/revisions/revision.repository.ts`
- Extend: `server/features/revisions/revision.service.ts`
- Create: `server/api/admin/works/[id]/revisions/index.get.ts`
- Create: `server/api/admin/works/[id]/revisions/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/diff.get.ts`
- Extend: `tests/integration/revision-publishing.test.ts`
- Extend: `tests/nuxt/admin-revision-api.test.ts`

- [ ] Write failing clone tests proving version monotonicity, `baseRevisionId` assignment, new row IDs, preserved stable keys, rewritten evidence source IDs, copied dual layouts, one-active-draft enforcement and unchanged V1 rows.
- [ ] Clone under a work-row lock in one transaction. Reject clone when no published revision exists or an active draft/review already exists.
- [ ] Return ordered history with status, version, timestamps and read-only revision detail. Diff compares a draft with its base, or a historical revision with its predecessor.
- [ ] Add stale-base publish coverage: a mismatched public pointer returns `409 base_revision_conflict` and leaves both revisions unchanged.
- [ ] Run focused integration/API tests, changed-file ESLint and `pnpm typecheck`.

### Task 9: Add V2 actions and historical read-only mode

**Files:**
- Extend: `app/pages/admin/works/index.vue`
- Extend: `app/pages/admin/works/[id]/revisions/[revisionId].vue`
- Extend: `app/components/admin/RevisionDiff.vue`
- Create: `app/components/admin/RevisionHistory.vue`
- Extend: `tests/nuxt/admin-work-list.test.ts`
- Extend: `tests/nuxt/revision-editor.test.ts`
- Extend: `tests/nuxt/layout-publish.test.ts`

- [ ] Write failing UI tests for “基于当前发布创建草稿”, active-draft suppression, V1/V2 labels, read-only archived V1, Diff against V1, and content/base conflict messages.
- [ ] Create V2 through the clone endpoint and redirect to its workspace. Disable every mutation control for published/archived history while keeping graph, evidence and Diff visible.
- [ ] After V2 publish, refresh the catalogue so V2 is “当前发布”, V1 is “历史版本”, and no active draft remains.
- [ ] Run focused page tests, changed-file ESLint and `pnpm typecheck`.

### Slice 3 gate

- [ ] Complete desktop E2E: publish V1 → clone V2 → edit relationship → inspect Diff → publish V2 → confirm V1 is immutable/read-only → confirm public APIs/page serve only V2.
- [ ] Assert a failed stale-content and stale-base operation never changes the public pointer.
- [ ] Run `pnpm exec playwright test tests/e2e/admin-versioning.spec.ts`, then `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.

## Slice 4: Operational closure

### Task 10: Harden, document and rehearse

**Files:**
- Modify: `tests/e2e/global-setup.ts`
- Modify: `tests/e2e/global-teardown.ts`
- Modify: `README.md`
- Modify: `.env.example`
- Modify: `docs/DEVELOPMENT_STATUS.md`
- Modify: this plan's checkboxes/status

- [ ] Seed a namespaced fictional work and administrator through existing test helpers; teardown only fixture-owned IDs.
- [ ] Document migration order, required auth/database variables, import limits, bootstrap without secrets in arguments, content-version conflict recovery and linear V1/V2 semantics.
- [ ] Rehearse one approved real work in a non-production database. Record only aggregate counts and validation gaps; do not commit copyrighted content or credentials.
- [ ] Run the final gate:

```bash
pnpm db:migrate
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

- [ ] Update `docs/DEVELOPMENT_STATUS.md` with exact passing counts and remaining AI-only scope.

## Completion gate

The feature is complete only when a non-developer administrator can log in, create a work, preview and commit a bounded JSON snapshot, correct content and evidence, save both layouts, review exact Diff and warnings, publish V1, clone and publish V2, inspect immutable V1 history, and recover from optimistic/base conflicts. Anonymous users cannot access management resources; public readers see exactly one atomically selected revision; failed imports or publishes leave no partial data; all final verification commands exit 0.
