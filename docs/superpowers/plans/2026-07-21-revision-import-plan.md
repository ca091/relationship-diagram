# Revision and Import Services Implementation Plan

**Status:** Superseded for execution ordering by `2026-07-21-multiversion-content-closure-plan.md`; retained as detailed service-layer reference.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add immutable draft/version services, evidence-aware validation, atomic publishing, and version-protected JSON snapshot import APIs.

**Architecture:** A framework-independent revision domain owns clone, diff, validation, import and publish operations. Admin HTTP handlers authenticate, parse input and translate typed domain errors; every mutation increments `contentVersion`, and publish requires both the current base revision and a validation result for the exact content version.

**Tech Stack:** TypeScript, Zod, Nuxt Nitro, PostgreSQL, Drizzle ORM, Vitest, Nuxt Test Utils

---

**Depends on:** `docs/superpowers/plans/2026-07-21-admin-foundation-plan.md` (**completed 2026-07-21**)

## File map

```text
server/database/schema.ts                         Metadata, provenance, evidence and version columns
server/features/revisions/revision.schema.ts      Admin revision DTO and mutation schemas
server/features/revisions/revision.repository.ts  Transactional snapshot persistence
server/features/revisions/revision-diff.ts        Stable-key pure diff
server/features/revisions/revision-validation.ts  Structured blocking/warning issues
server/features/revisions/revision.service.ts      Clone, edit, validate and atomic publish
server/features/import/import.schema.ts            Bounded JSON target-snapshot contract
server/features/import/import-normalizer.ts        Deterministic ordering and normalization
server/features/import/import.service.ts           Preview and atomic commit
server/api/admin/works/**                          Thin resource-oriented endpoints
tests/unit/revisions/**                            Pure diff and validation cases
tests/unit/import/**                               Schema and normalization cases
tests/integration/revision-publishing.test.ts       PostgreSQL lifecycle and rollback
tests/integration/revision-import.test.ts           Preview/version/atomicity behavior
tests/nuxt/admin-revision-api.test.ts               Auth, parsing and HTTP mapping
```

### Task 1: Extend persistence for managed content

**Files:**
- Modify: `server/database/schema.ts`
- Create: `server/features/revisions/revision.schema.ts`
- Create: `tests/unit/revisions/revision-schema.test.ts`
- Create: `tests/integration/managed-content-schema.test.ts`

- [ ] **Step 1: Write failing schema tests**

Assert metadata bounds, the allowed provenance states, positive `contentVersion`, and unique evidence targets:

```ts
expect(revisionMutationSchema.safeParse({ status: 'published' }).success).toBe(false)
expect(contentOriginSchema.options).toEqual(['manual', 'ai'])
expect(reviewStatusSchema.options).toEqual(['confirmed', 'needs_review', 'rejected'])
expect(workMetadataSchema.safeParse({ year: 0 }).success).toBe(false)
```

The integration test inserts two equal `(revisionId, targetKind, targetKey, sourceId)` evidence links and expects the second insert to fail.

- [ ] **Step 2: Verify tests fail**

Run: `pnpm test -- tests/unit/revisions/revision-schema.test.ts tests/integration/managed-content-schema.test.ts`

Expected: FAIL because the new columns and tables are absent.

- [ ] **Step 3: Add metadata, provenance and optimistic content versioning**

Add optional `originalTitle`, `description`, `year`, and `coverUrl` to `works`. Add `updatedAt` and positive `contentVersion` defaulting to 1 to `workRevisions`. Add these fields to factions, characters and relationships:

```ts
origin: contentOriginEnum('origin').notNull().default('manual'),
reviewStatus: reviewStatusEnum('review_status').notNull().default('confirmed')
```

Define shared Zod values in `revision.schema.ts`:

```ts
export const contentOriginSchema = z.enum(['manual', 'ai'])
export const reviewStatusSchema = z.enum(['confirmed', 'needs_review', 'rejected'])
export const mutableRevisionStatusSchema = z.enum(['draft', 'review'])
export const workMetadataSchema = z.object({
  originalTitle: z.string().trim().min(1).max(300).optional(),
  description: z.string().trim().min(1).max(4000).optional(),
  year: z.number().int().min(1).max(9999).optional(),
  coverUrl: z.string().url().max(2000).optional()
})
```

- [ ] **Step 4: Add sources and evidence links**

Create `sources` with revision ID, URL, title, domain, retrieved time and excerpt capped at 1000 characters. Create `evidenceLinks` with target kind `character | relationship`, target stable key and source ID. Add unique and revision indexes; both source and target must belong to the same revision, enforced by service validation and integration tests.

- [ ] **Step 5: Generate migration and pass schema tests**

Run:

```bash
pnpm db:generate
pnpm db:migrate
pnpm test -- tests/unit/revisions/revision-schema.test.ts tests/integration/managed-content-schema.test.ts
```

Expected: migration succeeds and both test files pass.

- [ ] **Step 6: Commit**

```bash
git add server/database/schema.ts server/features/revisions/revision.schema.ts tests/unit/revisions/revision-schema.test.ts tests/integration/managed-content-schema.test.ts drizzle
git commit -m "feat(data): add managed revision metadata and evidence"
```

### Task 2: Implement stable-key diff and immutable cloning

**Files:**
- Create: `server/features/revisions/revision-diff.ts`
- Create: `server/features/revisions/revision.repository.ts`
- Create: `server/features/revisions/revision.service.ts`
- Create: `tests/unit/revisions/revision-diff.test.ts`
- Create: `tests/integration/revision-publishing.test.ts`

- [ ] **Step 1: Write failing diff and clone tests**

Use complete snapshots and expect deterministic key lists:

```ts
expect(diffRevisions(v1, v2)).toEqual({
  work: { changed: false },
  factions: { added: [], updated: [], removed: [] },
  characters: { added: ['new-person'], updated: ['hero'], removed: [] },
  relationships: { added: ['hero:friend:new-person'], updated: [], removed: ['old-edge'] },
  sources: { added: [], updated: [], removed: [] },
  layouts: { factionChanged: false, freeChanged: true }
})
```

Integration assertions must prove cloned rows have new database IDs but the same stable keys, evidence source IDs are rewritten, and the published source revision remains unchanged.

- [ ] **Step 2: Verify the tests fail**

Run: `pnpm test -- tests/unit/revisions/revision-diff.test.ts tests/integration/revision-publishing.test.ts`

Expected: FAIL because revision services are missing.

- [ ] **Step 3: Implement a pure normalized diff**

Compare only public/admin editable fields, not row IDs or timestamps:

```ts
export interface CollectionDiff {
  added: string[]
  updated: string[]
  removed: string[]
}

const byKey = <T extends { stableKey: string }>(items: readonly T[]) =>
  new Map(items.map(item => [item.stableKey, item]))

const equalValue = (left: unknown, right: unknown) =>
  JSON.stringify(left) === JSON.stringify(right)
```

Sort all returned keys lexicographically so API and UI output is stable.

- [ ] **Step 4: Clone the full snapshot in one transaction**

`clonePublishedRevision(workId)` locks the work row, verifies the current pointer targets a published revision, creates the next version as `draft` with `baseRevisionId`, and copies factions, characters, relationships, layouts, sources and evidence. Build an old-source-ID to new-source-ID map before copying evidence.

```ts
export async function clonePublishedRevision(workId: string): Promise<{ revisionId: string }> {
  return db.transaction(async tx => {
    const source = await repository.lockPublishedSnapshot(tx, workId)
    const draft = await repository.createDraft(tx, source)
    await repository.cloneSnapshotCollections(tx, source.revision.id, draft.id)
    return { revisionId: draft.id }
  })
}
```

- [ ] **Step 5: Reject writes outside mutable states**

All repository mutation functions accept a locked revision and call:

```ts
function assertMutable(status: RevisionStatus): asserts status is 'draft' | 'review' {
  if (status !== 'draft' && status !== 'review') throw new ImmutableRevisionError()
}
```

Each successful mutation updates `updatedAt` and increments `contentVersion` in the same transaction.

- [ ] **Step 6: Run tests and commit**

Run: `pnpm test -- tests/unit/revisions/revision-diff.test.ts tests/integration/revision-publishing.test.ts`

Expected: diff, clone, ID rewrite and immutability cases pass.

```bash
git add server/features/revisions tests/unit/revisions tests/integration/revision-publishing.test.ts
git commit -m "feat(revisions): clone and diff immutable snapshots"
```

### Task 3: Validate and atomically publish revisions

**Files:**
- Create: `server/features/revisions/revision-validation.ts`
- Modify: `server/features/revisions/revision.service.ts`
- Create: `tests/unit/revisions/revision-validation.test.ts`
- Modify: `tests/integration/revision-publishing.test.ts`

- [ ] **Step 1: Write failing validation and publish tests**

Cover duplicate keys, dangling endpoints, story ranges, both-layout coordinate completeness, AI review state, AI evidence, manual missing-evidence warning, stale content version, stale base revision and rollback.

```ts
expect(validateRevision(manualWithoutEvidence)).toContainEqual(expect.objectContaining({
  code: 'relationship.missing_evidence',
  severity: 'warning',
  entityKey: 'hero:friend:guide',
  message: '人工关系尚未关联来源'
}))
expect(validateRevision(aiWithoutEvidence)).toContainEqual(expect.objectContaining({
  code: 'relationship.ai_missing_evidence', severity: 'blocking'
}))
```

- [ ] **Step 2: Verify failure**

Run: `pnpm test -- tests/unit/revisions/revision-validation.test.ts tests/integration/revision-publishing.test.ts`

Expected: FAIL because validation and publish operations are absent.

- [ ] **Step 3: Return all structured issues in one pass**

```ts
export interface PublishIssue {
  id: string
  code: string
  severity: 'blocking' | 'warning'
  entityKind?: 'work' | 'faction' | 'character' | 'relationship' | 'layout'
  entityKey?: string
  path?: readonly (string | number)[]
  message: string
}

export interface RevisionValidationResult {
  revisionId: string
  contentVersion: number
  issues: readonly PublishIssue[]
}
```

Do not stop after the first issue. Require every character key in both `faction` and `free` layouts; extra unknown position keys are blocking.

- [ ] **Step 4: Implement atomic publish with two conflict checks**

```ts
await db.transaction(async tx => {
  const work = await repository.lockWork(tx, workId)
  const draft = await repository.lockRevision(tx, revisionId)
  if (draft.contentVersion !== requestedContentVersion) throw new ContentVersionConflictError()
  if (draft.baseRevisionId !== work.currentPublishedRevisionId) throw new BaseRevisionConflictError()
  const result = await validateRevisionInTransaction(tx, draft.id)
  if (result.issues.some(issue => issue.severity === 'blocking')) throw new RevisionNotPublishableError(result)
  await repository.archiveCurrentPublished(tx, work.currentPublishedRevisionId)
  await repository.markPublished(tx, draft.id)
  await repository.pointWorkAtRevision(tx, work.id, draft.id)
})
```

Build each issue ID as `${code}:${entityKind ?? 'revision'}:${entityKey ?? '-'}`. Warnings must be echoed in the publish request as acknowledged issue IDs; reject any missing warning ID with `422`.

- [ ] **Step 5: Run tests and commit**

Run: `pnpm test -- tests/unit/revisions/revision-validation.test.ts tests/integration/revision-publishing.test.ts`

Expected: all validation, conflict and rollback cases pass.

```bash
git add server/features/revisions tests/unit/revisions/revision-validation.test.ts tests/integration/revision-publishing.test.ts
git commit -m "feat(revisions): validate and atomically publish snapshots"
```

### Task 4: Define bounded JSON target snapshots and preview diffs

**Files:**
- Create: `server/features/import/import.schema.ts`
- Create: `server/features/import/import-normalizer.ts`
- Create: `server/features/import/import.service.ts`
- Create: `tests/unit/import/import-schema.test.ts`
- Create: `tests/unit/import/import-normalizer.test.ts`
- Create: `tests/integration/revision-import.test.ts`

- [ ] **Step 1: Write failing import boundary tests**

Reject payloads over 1 MiB, more than 200 characters, more than 2000 relationships, strings over their field limits, HTML tags, duplicate stable keys, dangling evidence IDs and unknown layout keys. Accept deterministic unordered valid input.

```ts
expect(importSnapshotSchema.safeParse(validImport).success).toBe(true)
expect(importSnapshotSchema.safeParse({ ...validImport, characters: manyCharacters(201) }).success).toBe(false)
expect(() => parseImportBody('<script>alert(1)</script>')).toThrow(ImportValidationError)
```

- [ ] **Step 2: Verify failure**

Run: `pnpm test -- tests/unit/import`

Expected: FAIL because import modules do not exist.

- [ ] **Step 3: Define the complete target-snapshot schema**

```ts
export const importSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  work: z.object({
    title: z.string().trim().min(1).max(300),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(255),
    unitType: z.enum(['episode', 'chapter']),
    totalUnits: z.number().int().positive().max(100_000)
  }).and(workMetadataSchema),
  factions: z.array(importFactionSchema).max(100),
  characters: z.array(importCharacterSchema).max(200),
  relationships: z.array(importRelationshipSchema).max(2000),
  sources: z.array(importSourceSchema).max(2000),
  evidence: z.array(importEvidenceSchema).max(5000),
  layouts: z.object({
    faction: z.object({ positions: layoutPositionsSchema }),
    free: z.object({ positions: layoutPositionsSchema })
  })
})
```

Use `.superRefine()` to forbid `<` and `>` in plain-text fields and to apply the same graph-reference and timeline rules as `workGraphSchema`.

- [ ] **Step 4: Normalize and preview without writing**

Trim strings, deduplicate aliases, sort collections by explicit order then stable key, normalize source URLs, and return:

```ts
export interface ImportPreview {
  revisionId: string
  contentVersion: number
  previewHash: string
  normalized: ImportSnapshot
  diff: RevisionDiff
  issues: readonly PublishIssue[]
}
```

The preview service loads the current draft snapshot, performs no insert/update/delete, and computes the exact replacement diff. Compute `previewHash` as lowercase hexadecimal SHA-256 over canonical JSON with recursively sorted object keys and normalized collection order.

- [ ] **Step 5: Commit the exact preview atomically**

The commit request resends the original snapshot plus `previewHash` and `contentVersion`; the server reparses and renormalizes it, recomputes the hash, then rejects any mismatch. `commitImport({ snapshot, previewHash, contentVersion })` locks the draft, compares `contentVersion`, deletes mutable snapshot collections in dependency order, inserts the normalized target collections, then increments `contentVersion` once. No raw or normalized preview is persisted between requests. Any insert error rolls back the entire replacement.

- [ ] **Step 6: Run tests and commit**

Run: `pnpm test -- tests/unit/import tests/integration/revision-import.test.ts`

Expected: bounds, normalization, no-write preview, stale version and rollback cases pass.

```bash
git add server/features/import tests/unit/import tests/integration/revision-import.test.ts
git commit -m "feat(import): preview and commit versioned graph snapshots"
```

### Task 5: Expose resource-oriented admin revision APIs

**Files:**
- Create: `server/api/admin/works/index.get.ts`
- Create: `server/api/admin/works/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId].get.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId].patch.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/diff.get.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/validate.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/publish.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/import/preview.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/import/commit.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/layouts/[mode].put.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/factions/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/factions/[key].patch.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/factions/[key].delete.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/characters/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/characters/[key].patch.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/characters/[key].delete.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/relationships/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/relationships/[key].patch.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/relationships/[key].delete.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/sources/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/sources/[sourceId].patch.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/sources/[sourceId].delete.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/evidence/index.post.ts`
- Create: `server/api/admin/works/[id]/revisions/[revisionId]/evidence/[evidenceId].delete.ts`
- Create: `server/utils/admin-error.ts`
- Create: `tests/nuxt/admin-revision-api.test.ts`

- [ ] **Step 1: Write failing HTTP boundary tests**

For every endpoint assert `401` without a session, Zod rejection before service calls, `409` for immutable/stale revisions, `422` with complete issues, `429` for publish limit exhaustion, and no raw database error text.

```ts
expect(await adminRequest('POST', publishPath, publishBody, anonymousHeaders)).toMatchObject({ status: 401 })
expect(await adminRequest('POST', publishPath, staleBody, adminHeaders)).toMatchObject({
  status: 409,
  body: { code: 'content_version_conflict' }
})
```

- [ ] **Step 2: Verify API tests fail**

Run: `pnpm test -- tests/nuxt/admin-revision-api.test.ts`

Expected: FAIL because admin endpoints do not exist.

- [ ] **Step 3: Implement one thin handler pattern and reuse domain schemas**

Each handler follows this shape:

```ts
export default defineEventHandler(async event => {
  await requireAdmin(event)
  await enforceRateLimit(event, 'publish', { limit: 10, windowSeconds: 60 })
  const params = revisionRouteParamsSchema.parse(getRouterParams(event))
  const body = publishRevisionBodySchema.parse(await readBody(event))
  try {
    return await publishRevision({ ...params, ...body })
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
```

Do not put SQL, diff logic, import normalization or publish rules in route files.

- [ ] **Step 4: Add CRUD schemas with optimistic version checks**

Every write body includes `contentVersion`. Entity creation accepts a stable key; entity updates never rename it. Deletion uses the stable key in the path. Return the new `contentVersion` after every successful mutation.

Revision status changes go through `PATCH .../[revisionId]` with `{ contentVersion, status }`. The service permits `draft → review` only when a fresh validation has no blocking issues, permits `review → draft`, and reserves `review → published` for the publish service. Add API and integration cases for every allowed and rejected transition.

- [ ] **Step 5: Run the service phase gate**

Run:

```bash
pnpm db:migrate
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Expected: all commands exit 0 and API tests prove no admin mutation bypasses authorization or revision services.

- [ ] **Step 6: Commit**

```bash
git add server/api/admin server/utils/admin-error.ts tests/nuxt/admin-revision-api.test.ts
git commit -m "feat(admin): expose revision and import APIs"
```

## Phase completion gate

Using API tests against PostgreSQL, create an empty work, commit an imported target snapshot, edit one entity, validate, publish V1, clone V2, publish V2 and confirm the public pointer moves atomically. Confirm V1 rows remain unchanged, preview requests never write, stale `contentVersion` and stale `baseRevisionId` both return 409, and manual missing evidence is a warning rather than a blocker.
