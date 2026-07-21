# Admin Authoring Workspace Implementation Plan

**Status:** Superseded for execution ordering by `2026-07-21-multiversion-content-closure-plan.md`; retained as detailed UI reference.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver the browser-based workflow for JSON import, manual editing, evidence and dual-layout review, validation, Diff and V1/V2 publishing.

**Architecture:** The revision page owns remote state, optimistic `contentVersion`, dirty navigation and save status. Focused child editors emit typed mutations but never call APIs; import, layout, Diff and publishing panels consume the same revision DTO and invalidate validation whenever content changes.

**Tech Stack:** Nuxt 4, Vue 3, Nuxt UI 4, TypeScript, Zod, Cytoscape.js, Vitest, Vue Test Utils, Playwright

---

**Depends on:** completion of `docs/superpowers/plans/2026-07-21-revision-import-plan.md`

## File map

```text
app/pages/admin/works/index.vue                         Managed work catalogue
app/pages/admin/works/new.vue                           Empty-work creation and import entry
app/pages/admin/works/[id]/revisions/[revisionId].vue   Revision workspace composition
app/components/admin/import/ImportPreview.vue           Normalized target and exact diff
app/components/admin/import/ImportIssues.vue            Blocking/warning issue list
app/components/admin/editors/WorkEditor.vue             Work metadata fields
app/components/admin/editors/FactionEditor.vue          Faction collection editor
app/components/admin/editors/CharacterEditor.vue        Character collection editor
app/components/admin/editors/RelationshipEditor.vue     Endpoint-safe relationship editor
app/components/admin/editors/EvidenceEditor.vue         Sources and evidence links
app/components/admin/LayoutEditor.client.vue             Dual Cytoscape position editor
app/components/admin/RevisionDiff.vue                   Stable-key changes
app/components/admin/PublishChecklist.vue               Validation and publish confirmation
app/composables/useAdminRevision.ts                      Fetch, mutate and version coordination
app/composables/useDirtyNavigation.ts                    Unsaved-change protection
tests/nuxt/admin-work-list.test.ts                       List/create page behavior
tests/nuxt/import-workspace.test.ts                      Preview and stale-version flows
tests/nuxt/revision-editor.test.ts                       Focused editor contracts
tests/nuxt/layout-publish.test.ts                        Layout and checklist behavior
tests/e2e/admin-versioning.spec.ts                       Complete V1/V2 browser workflow
```

### Task 1: Build the managed work list and create flow

**Files:**
- Create: `app/pages/admin/works/index.vue`
- Create: `app/pages/admin/works/new.vue`
- Create: `tests/nuxt/admin-work-list.test.ts`

- [ ] **Step 1: Write failing list and creation tests**

Assert middleware use, loading/error/empty states, current published version, draft status, and creation redirects to the new draft:

```ts
expect(definePageMeta).toHaveBeenCalledWith({ middleware: 'admin' })
expect(wrapper.text()).toContain('当前发布版本 v2')
expect(wrapper.text()).toContain('草稿 v3')
await wrapper.get('form').trigger('submit')
expect(navigateTo).toHaveBeenCalledWith('/admin/works/work-1/revisions/revision-1')
```

- [ ] **Step 2: Verify failure**

Run: `pnpm test -- tests/nuxt/admin-work-list.test.ts`

Expected: FAIL because admin work pages do not exist.

- [ ] **Step 3: Implement the task-oriented work list**

Call `GET /api/admin/works`, show title, medium, current version, draft version, issue counts and update time. Provide explicit actions: open draft, create draft from published, or view public work. Do not invent counts or status client-side.

- [ ] **Step 4: Implement empty-work creation**

Use a Zod-backed Nuxt UI form with title, slug, unit type, total units and optional metadata. Submit:

```ts
const created = await $fetch<CreatedWork>('/api/admin/works', {
  method: 'POST',
  body: createWorkSchema.parse(form)
})
await navigateTo(`/admin/works/${created.workId}/revisions/${created.revisionId}`)
```

The server creates an empty draft; the page never creates a published record directly.

- [ ] **Step 5: Run tests, typecheck and commit**

Run: `pnpm test -- tests/nuxt/admin-work-list.test.ts && pnpm typecheck`

Expected: both commands pass.

```bash
git add app/pages/admin/works tests/nuxt/admin-work-list.test.ts
git commit -m "feat(admin): add managed work catalogue"
```

### Task 2: Add version-protected JSON import preview and commit

**Files:**
- Create: `app/components/admin/import/ImportPreview.vue`
- Create: `app/components/admin/import/ImportIssues.vue`
- Create: `app/composables/useAdminRevision.ts`
- Create: `tests/nuxt/import-workspace.test.ts`
- Modify: `app/pages/admin/works/[id]/revisions/[revisionId].vue`

- [ ] **Step 1: Write failing import interaction tests**

Cover file/paste input, client byte limit, preview without mutation, exact added/updated/removed counts, blocking issues, warning confirmation, commit, and stale `contentVersion` refresh:

```ts
await wrapper.get('[data-import-preview]').trigger('click')
expect($fetch).toHaveBeenCalledWith(expect.stringContaining('/import/preview'), expect.anything())
expect(wrapper.text()).toContain('删除 2 条关系')
expect(wrapper.get('[data-import-commit]').attributes('disabled')).toBeDefined()
```

- [ ] **Step 2: Verify failure**

Run: `pnpm test -- tests/nuxt/import-workspace.test.ts`

Expected: FAIL because the workspace and import components do not exist.

- [ ] **Step 3: Implement revision coordination composable**

Expose read-only revision data and mutation methods that always send the current version and replace it with the response version:

```ts
async function mutate<T>(request: MutationRequest): Promise<T> {
  const result = await $fetch<T & { contentVersion: number }>(request.url, {
    method: request.method,
    body: { ...request.body, contentVersion: revision.value.contentVersion }
  })
  revision.value.contentVersion = result.contentVersion
  validation.value = undefined
  return result
}
```

On `409 content_version_conflict`, stop automatic retries, refetch the revision, and show that unsaved local input was not applied.

- [ ] **Step 4: Implement bounded input and preview UI**

Accept `.json` or pasted JSON, reject over 1 MiB before upload, and send raw JSON only to preview. Render normalized totals, the exact Diff and all issues. Never render raw HTML from imported strings.

- [ ] **Step 5: Commit only the reviewed preview**

Keep the original JSON only in component memory. The commit button resends it with preview `contentVersion` and `previewHash`; the server renormalizes and verifies the hash before writing. Disable commit for blocking issues. Require a checkbox confirming every removal count and every warning before sending.

- [ ] **Step 6: Run tests and commit**

Run: `pnpm test -- tests/nuxt/import-workspace.test.ts && pnpm typecheck`

Expected: preview, commit and stale-version tests pass.

```bash
git add app/components/admin/import app/composables/useAdminRevision.ts app/pages/admin/works tests/nuxt/import-workspace.test.ts
git commit -m "feat(admin): add reviewed JSON snapshot import"
```

### Task 3: Build focused manual editors

**Files:**
- Create: `app/components/admin/editors/WorkEditor.vue`
- Create: `app/components/admin/editors/FactionEditor.vue`
- Create: `app/components/admin/editors/CharacterEditor.vue`
- Create: `app/components/admin/editors/RelationshipEditor.vue`
- Create: `app/composables/useDirtyNavigation.ts`
- Modify: `app/pages/admin/works/[id]/revisions/[revisionId].vue`
- Create: `tests/nuxt/revision-editor.test.ts`

- [ ] **Step 1: Write failing component-contract tests**

Each editor receives one typed model and emits a complete parsed mutation. Cover stable-key read-only behavior after creation, endpoint selectors, timeline limits, aliases, delete confirmation, field errors and dirty navigation:

```ts
expect(characterEditor.emitted('save')?.[0]?.[0]).toEqual(characterUpdateSchema.parse(formValue))
expect(relationshipEditor.get('[name="sourceKey"]').findAll('option')).toHaveLength(visibleCharacters.length)
expect(wrapper.get('[data-stable-key]').attributes('readonly')).toBeDefined()
```

- [ ] **Step 2: Verify failure**

Run: `pnpm test -- tests/nuxt/revision-editor.test.ts`

Expected: FAIL because focused editors are absent.

- [ ] **Step 3: Implement small editors with no API knowledge**

Each component uses `UForm` plus the shared Zod schema, emits `save`, `delete`, and `cancel`, and receives `saving`, `errors`, and collection choices as props. It must not import `$fetch`, routes or `useAdminRevision`.

```ts
const emit = defineEmits<{
  save: [value: CharacterUpdate]
  delete: [stableKey: string]
  cancel: []
}>()

const submit = () => emit('save', characterUpdateSchema.parse(form))
```

- [ ] **Step 4: Compose editors with one save state**

The revision page opens one editor at a time, calls the composable mutation, maps server `path` errors back to fields, and refreshes the local collection after success. Disable navigation while a request is pending; prompt only for unsaved local form changes.

- [ ] **Step 5: Run tests and commit**

Run: `pnpm test -- tests/nuxt/revision-editor.test.ts && pnpm typecheck`

Expected: editor boundaries and navigation protection pass.

```bash
git add app/components/admin/editors app/composables/useDirtyNavigation.ts app/pages/admin/works tests/nuxt/revision-editor.test.ts
git commit -m "feat(admin): add manual graph revision editors"
```

### Task 4: Add evidence editing and dual-layout persistence

**Files:**
- Create: `app/components/admin/editors/EvidenceEditor.vue`
- Create: `app/components/admin/LayoutEditor.client.vue`
- Modify: `app/pages/admin/works/[id]/revisions/[revisionId].vue`
- Create: `tests/nuxt/evidence-editor.test.ts`
- Create: `tests/nuxt/layout-publish.test.ts`

- [ ] **Step 1: Write failing evidence and layout tests**

Cover URL/source editing, evidence targets, manual warning text, both layout tabs, finite positions, missing-node errors and version updates:

```ts
expect(evidenceWrapper.text()).toContain('人工关系可在确认警告后发布')
await layoutWrapper.get('[data-layout-mode="free"]').trigger('click')
expect(layoutWrapper.emitted('save')?.[0]?.[0]).toEqual({
  mode: 'free',
  positions: { hero: { x: 10, y: 20 } }
})
```

- [ ] **Step 2: Verify failure**

Run: `pnpm test -- tests/nuxt/evidence-editor.test.ts tests/nuxt/layout-publish.test.ts`

Expected: FAIL because evidence and layout editors do not exist.

- [ ] **Step 3: Implement evidence forms**

Edit source URL, title and short excerpt separately from links. Target selectors contain only stable keys in the current draft. Display AI missing evidence as blocking and manual missing evidence as warning; do not let the client downgrade server issue severity.

- [ ] **Step 4: Implement a client-only dual-layout editor**

Initialize Cytoscape from the full draft. Switching tabs loads saved coordinates for that mode or runs a deterministic layout. Save only finite character coordinates:

```ts
const positions = Object.fromEntries(
  cy.nodes('[kind = "character"]').map(node => [
    String(node.data('characterKey')),
    { x: node.position('x'), y: node.position('y') }
  ])
)
emit('save', layoutUpdateSchema.parse({ mode: activeMode.value, positions }))
```

Never persist viewport, selection, muted classes or faction compound-node coordinates.

- [ ] **Step 5: Run tests and commit**

Run: `pnpm test -- tests/nuxt/evidence-editor.test.ts tests/nuxt/layout-publish.test.ts && pnpm typecheck`

Expected: evidence and dual-layout tests pass.

```bash
git add app/components/admin app/pages/admin/works tests/nuxt/evidence-editor.test.ts tests/nuxt/layout-publish.test.ts
git commit -m "feat(admin): edit evidence and dual graph layouts"
```

### Task 5: Add Diff, validation and guarded publishing

**Files:**
- Create: `app/components/admin/RevisionDiff.vue`
- Create: `app/components/admin/PublishChecklist.vue`
- Modify: `app/pages/admin/works/[id]/revisions/[revisionId].vue`
- Modify: `tests/nuxt/layout-publish.test.ts`

- [ ] **Step 1: Write failing review and publish tests**

Assert exact Diff groups, issue links, validation-version invalidation, warning acknowledgement, version naming, conflict state and disabled publish:

```ts
expect(wrapper.text()).toContain('新增人物 2')
expect(wrapper.get('[data-publish]').attributes('disabled')).toBeDefined()
await wrapper.get('[data-validate]').trigger('click')
await acknowledgeAllWarnings(wrapper)
expect(wrapper.get('[data-publish]').attributes('disabled')).toBeUndefined()
```

- [ ] **Step 2: Verify failure**

Run: `pnpm test -- tests/nuxt/layout-publish.test.ts`

Expected: FAIL because review components are missing.

- [ ] **Step 3: Render server-owned Diff and issues**

Group additions, updates and removals by entity kind and stable key. Issue links open the corresponding editor or layout tab. Do not recompute whether an issue blocks publishing on the client; use server severity.

- [ ] **Step 4: Bind validation to the exact content version**

Store `{ revisionId, contentVersion, issues }`. Any successful edit, import, evidence or layout save clears it. Enable publish only when the current revision version equals the validation version and no blocking issue exists.

- [ ] **Step 5: Confirm and publish**

Require acknowledgement of each warning and a modal naming `v{revision.version}`. Send:

```ts
await $fetch(publishEndpoint, {
  method: 'POST',
  body: {
    contentVersion: validation.contentVersion,
    acknowledgedWarningIds: validation.issues
      .filter(issue => issue.severity === 'warning')
      .map(issue => issue.id)
  }
})
```

On success navigate to `/works/{slug}`; on `409` keep the draft visible and show whether content or base revision changed.

- [ ] **Step 6: Run tests and commit**

Run: `pnpm test -- tests/nuxt/layout-publish.test.ts && pnpm typecheck && pnpm build`

Expected: checklist tests, typecheck and build pass.

```bash
git add app/components/admin app/pages/admin/works tests/nuxt/layout-publish.test.ts
git commit -m "feat(admin): review and publish graph revisions"
```

### Task 6: Verify V1/V2 operations and deployment readiness

**Files:**
- Create: `tests/e2e/admin-versioning.spec.ts`
- Modify: `tests/e2e/global-setup.ts`
- Modify: `tests/e2e/global-teardown.ts`
- Modify: `README.md`
- Modify: `.env.example`

- [ ] **Step 1: Add deterministic administrator and import fixtures**

Create one admin in the isolated test database through the bootstrap path. Add a JSON fixture with three characters, two relationships, one source, one evidence link and both complete layouts. Teardown deletes only IDs in the E2E fixture namespace.

- [ ] **Step 2: Write the complete browser workflow**

The desktop project must:

1. Redirect anonymous `/admin/works` access to login.
2. Sign in and create a work.
3. Preview and commit JSON without writing during preview.
4. Edit a manual relationship and acknowledge its missing-evidence warning.
5. Save both layouts and publish V1.
6. Verify the public graph serves V1.
7. Clone V2, edit one relationship, validate and publish.
8. Verify public APIs serve V2 while the admin can still read V1.

The mobile project verifies login, import issue review and the publish checklist at a 360×800 viewport.

- [ ] **Step 3: Document the real operating procedure**

Update README with auth environment variables, import limits, migration order, deployment secret requirements and recovery from version conflicts. Use this bootstrap example so the password is not placed in shell history or process arguments:

```bash
read -s ADMIN_BOOTSTRAP_PASSWORD
export ADMIN_BOOTSTRAP_PASSWORD
pnpm admin:create -- --email admin@example.test --name Administrator
unset ADMIN_BOOTSTRAP_PASSWORD
```

Never put a real password or secret in examples.

- [ ] **Step 4: Run the full gate**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm build
```

Expected: every command exits 0, including desktop and mobile V1/V2 workflows.

- [ ] **Step 5: Perform one real-content rehearsal**

In a non-production environment, import one approved real work, fix every blocking issue, explicitly review warnings, publish V1 and verify public progress filtering. Record only aggregate counts and discovered validation gaps; do not commit copyrighted source text or credentials.

- [ ] **Step 6: Commit**

```bash
git add tests/e2e README.md .env.example
git commit -m "test(admin): verify complete content operations workflow"
```

## Phase completion gate

An administrator who did not write the software can create a work, review an exact JSON replacement, manually correct data, attach evidence, save both layouts, publish V1 and V2, and recover safely from stale-content and stale-base conflicts. Public users see only the current published revision, old revisions remain immutable, and no AI dependency is required. Only after this gate passes should `docs/superpowers/plans/2026-07-20-ai-content-pipeline-plan.md` begin.
