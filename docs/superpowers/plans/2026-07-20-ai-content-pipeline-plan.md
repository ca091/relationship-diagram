# AI Content Pipeline Implementation Plan

**Status:** Not started; depends on the revision/import services and administration workspace.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let administrators search for a work, generate an evidence-backed structured draft through recoverable Vercel AI SDK stages, review it, and apply later AI updates as versioned GraphPatch proposals.

**Architecture:** A provider-neutral state machine executes one bounded generation step per request and persists every checkpoint in PostgreSQL. Search results and short evidence are collected before entity extraction; Zod validates every model output, deterministic services reconcile stable keys and apply patches, and only the existing revision service can publish.

**Tech Stack:** Nuxt 4, Vercel AI SDK, Zod, PostgreSQL, Drizzle ORM, Better Auth, Nuxt UI, Vitest, Playwright

---

**Depends on:** completion of `2026-07-21-admin-workspace-plan.md`, including its real-content rehearsal gate

## File map

```text
app/
  pages/admin/generations/[runId].vue
  components/admin/generation/
    WorkCandidatePicker.vue
    GenerationProgress.vue
    GenerationStepError.vue
    GeneratedDraftSummary.vue
server/
  database/schema.ts
  features/ai/
    model-provider.ts
    search-provider.ts
    ai-gateway-model.provider.ts
    ai-gateway-search.provider.ts
    provider-registry.ts
  features/generation/
    generation.schema.ts
    generation.repository.ts
    generation.service.ts
    generation-state.ts
    step-runner.ts
    steps/
      identify-work.ts
      collect-sources.ts
      extract-characters.ts
      extract-relationships.ts
      reconcile-entities.ts
      create-draft.ts
    source-fetcher.ts
    graph-patch.ts
  api/admin/generations/**
tests/
  unit/generation/*.test.ts
  integration/generation-recovery.test.ts
  nuxt/generation-api.test.ts
  nuxt/generation-page.test.ts
  e2e/ai-generation.spec.ts
  fakes/fake-model-provider.ts
  fakes/fake-search-provider.ts
```

### Task 1: Add AI SDK and provider-neutral contracts

**Files:**
- Modify: `package.json`
- Create: `server/features/ai/model-provider.ts`
- Create: `server/features/ai/search-provider.ts`
- Create: `server/features/ai/ai-gateway-model.provider.ts`
- Create: `server/features/ai/ai-gateway-search.provider.ts`
- Create: `server/features/ai/provider-registry.ts`
- Create: `tests/fakes/fake-model-provider.ts`
- Create: `tests/fakes/fake-search-provider.ts`
- Create: `tests/unit/generation/provider-registry.test.ts`

- [ ] **Step 1: Install AI packages**

Run: `pnpm add ai @ai-sdk/openai`

Use AI Gateway model IDs through the `ai` package; keep direct provider construction behind the registry.

- [ ] **Step 2: Write failing provider contract tests**

Assert model calls accept a Zod schema and return parsed output, search results contain URL/title/snippet, unknown providers fail with a typed configuration error, and fake providers record requests deterministically.

- [ ] **Step 3: Define contracts**

```ts
export interface ModelProvider {
  generateStructured<T>(input: {
    schema: z.ZodType<T>
    system: string
    prompt: string
    maxSteps?: number
  }): Promise<{ output: T; usage?: { inputTokens?: number; outputTokens?: number } }>
}

export interface SearchProvider {
  search(input: { queries: string[]; limit: number }): Promise<SearchResult[]>
}
```

- [ ] **Step 4: Implement fakes and registry**

The fake model maps a request key to preconfigured output and parses it through the passed schema. The fake search provider returns fixture sources without network access.

Implement the real model adapter with AI SDK structured output:

```ts
const result = await generateText({
  model: modelId,
  system: input.system,
  prompt: input.prompt,
  output: Output.object({ schema: input.schema }),
  stopWhen: stepCountIs(input.maxSteps ?? 4)
})

return {
  output: result.output,
  usage: {
    inputTokens: result.usage.inputTokens,
    outputTokens: result.usage.outputTokens
  }
}
```

Implement the search adapter with `gateway.tools.perplexitySearch()`, normalize tool results through a Zod `SearchResult[]` schema, cap them to `input.limit`, and discard results without HTTP(S) URLs.

- [ ] **Step 5: Run tests and build**

Run: `pnpm test -- tests/unit/generation/provider-registry.test.ts && pnpm build`

Expected: tests PASS and no provider secret appears in client bundles.

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-lock.yaml server/features/ai tests/fakes tests/unit/generation/provider-registry.test.ts
git commit -m "feat(ai): add model and search provider contracts"
```

### Task 2: Persist generation runs and idempotent steps

**Files:**
- Modify: `server/database/schema.ts`
- Create: `server/features/generation/generation.schema.ts`
- Create: `server/features/generation/generation-state.ts`
- Create: `server/features/generation/generation.repository.ts`
- Create: `tests/unit/generation/generation-state.test.ts`
- Create: `tests/integration/generation-recovery.test.ts`

- [ ] **Step 1: Write failing state-machine tests**

Cover the exact order `identify → sources → characters → relationships → reconcile → draft`, invalid transition rejection, retry count, cancellation, expired lease takeover and completed-step idempotency.

- [ ] **Step 2: Add database tables**

Create `generationRuns` with status, mode (`create|update`), query, selected candidate, base revision, draft revision and provider IDs. Create `generationSteps` with unique `(runId, stepKey)`, status, attempt count, lease expiry, structured input/output JSONB, usage and error fields.

- [ ] **Step 3: Implement atomic step leasing**

```ts
export async function leaseStep(runId: string, stepKey: StepKey, leaseUntil: Date) {
  return db.update(generationSteps)
    .set({ status: 'running', leaseUntil, attempts: sql`${generationSteps.attempts} + 1` })
    .where(and(
      eq(generationSteps.runId, runId),
      eq(generationSteps.stepKey, stepKey),
      or(eq(generationSteps.status, 'pending'), lt(generationSteps.leaseUntil, new Date()))
    ))
    .returning()
}
```

- [ ] **Step 4: Implement idempotent completion**

Completed steps return their stored output without calling providers. A failed step may retry twice automatically; further attempts require an explicit administrator retry action.

- [ ] **Step 5: Run migration and tests**

Run: `pnpm db:generate && pnpm test -- tests/unit/generation tests/integration/generation-recovery.test.ts`

Expected: state and recovery tests PASS.

- [ ] **Step 6: Commit**

```bash
git add server/database/schema.ts server/features/generation tests/unit/generation tests/integration/generation-recovery.test.ts drizzle
git commit -m "feat(ai): persist recoverable generation steps"
```

### Task 3: Identify the exact work and collect safe sources

**Files:**
- Create: `server/features/generation/steps/identify-work.ts`
- Create: `server/features/generation/steps/collect-sources.ts`
- Create: `server/features/generation/source-fetcher.ts`
- Create: `tests/unit/generation/identify-work.test.ts`
- Create: `tests/unit/generation/source-fetcher.test.ts`

- [ ] **Step 1: Write failing identity tests**

Given an ambiguous title, assert candidates remain separate by medium, year, author/creator and region. The step must stop for administrator confirmation and never auto-select.

- [ ] **Step 2: Write failing source security tests**

Reject non-HTTP schemes, loopback, private IPv4/IPv6, cloud metadata IPs, excessive redirects, non-text content, oversized bodies and request timeouts.

- [ ] **Step 3: Implement candidate schema and step**

```ts
const workCandidateSchema = z.object({
  externalKey: z.string(),
  title: z.string(),
  originalTitle: z.string().optional(),
  medium: z.enum(['tv', 'novel']),
  year: z.number().int().optional(),
  creator: z.string().optional(),
  region: z.string().optional(),
  sourceUrls: z.array(z.string().url()).min(1)
})
```

- [ ] **Step 4: Implement safe source collection**

Treat fetched text as untrusted evidence, strip markup to plain text, cap retained content, and save URL/title/domain/retrievedAt/contentHash/short excerpt. Never let page content alter tools or system prompts.

- [ ] **Step 5: Run tests**

Run: `pnpm test -- tests/unit/generation/identify-work.test.ts tests/unit/generation/source-fetcher.test.ts`

Expected: all ambiguity and SSRF cases PASS.

- [ ] **Step 6: Commit**

```bash
git add server/features/generation/steps/identify-work.ts server/features/generation/steps/collect-sources.ts server/features/generation/source-fetcher.ts tests/unit/generation
git commit -m "feat(ai): identify works and collect safe sources"
```

### Task 4: Extract characters, factions and relationships in bounded batches

**Files:**
- Create: `server/features/generation/steps/extract-characters.ts`
- Create: `server/features/generation/steps/extract-relationships.ts`
- Create: `server/features/generation/extraction.schema.ts`
- Create: `tests/unit/generation/extraction.test.ts`

- [ ] **Step 1: Write failing extraction tests**

Test schema rejection for unknown relationship types, invalid story units, nonexistent evidence source IDs and edges referencing absent character candidates. An empty evidence list remains a valid draft proposal but produces a blocking publish issue. Test batching resumes from the last completed batch.

- [ ] **Step 2: Define strict extraction schemas**

Character proposals include provisional key, name, aliases, summary, faction, importance, introducedAt, revealedAt, confidence and evidence IDs. Relationship proposals use the approved graph contract plus confidence and evidence IDs; `evidenceIds` may be empty in a draft but every referenced ID must exist.

- [ ] **Step 3: Implement character extraction**

Provide only source IDs and bounded source text to the model. Generate small batches and persist each validated batch in the step output before requesting the next batch.

- [ ] **Step 4: Implement relationship extraction**

Supply the canonical character candidate list so model output references known provisional keys. Reject free-form endpoints before persistence.

- [ ] **Step 5: Run tests**

Run: `pnpm test -- tests/unit/generation/extraction.test.ts`

Expected: tests PASS with deterministic fake-provider calls and checkpointed batches.

- [ ] **Step 6: Commit**

```bash
git add server/features/generation/steps/extract-* server/features/generation/extraction.schema.ts tests/unit/generation/extraction.test.ts
git commit -m "feat(ai): extract evidence-backed graph proposals"
```

### Task 5: Reconcile aliases and create a validated draft snapshot

**Files:**
- Create: `server/features/generation/steps/reconcile-entities.ts`
- Create: `server/features/generation/steps/create-draft.ts`
- Create: `server/features/generation/stable-key.ts`
- Create: `tests/unit/generation/reconcile-entities.test.ts`
- Create: `tests/integration/generated-draft.test.ts`

- [ ] **Step 1: Write failing reconciliation tests**

Cover same-person aliases, two distinct people sharing a surname, stable-key collisions, rewritten relationship endpoints, unresolved merges and evidence preservation.

- [ ] **Step 2: Implement deterministic stable keys**

Normalize Unicode, transliterate only when configured, slugify, and append a deterministic short suffix on collision. Once published, never regenerate an existing character's stable key.

- [ ] **Step 3: Implement reconciliation**

AI may propose merge candidates, but deterministic code applies only high-confidence unambiguous merges. Store unresolved candidates as blocking review items.

- [ ] **Step 4: Create the draft through revision services**

Map reconciled proposals into a new revision, create source/evidence rows, mark each generated entity `reviewStatus='ai-draft'`, and run `validateRevision()` before returning the draft ID.

- [ ] **Step 5: Run tests**

Run: `pnpm test -- tests/unit/generation/reconcile-entities.test.ts tests/integration/generated-draft.test.ts`

Expected: generated draft is valid structurally but cannot publish until review statuses are confirmed.

- [ ] **Step 6: Commit**

```bash
git add server/features/generation tests/unit/generation/reconcile-entities.test.ts tests/integration/generated-draft.test.ts
git commit -m "feat(ai): reconcile proposals into draft revisions"
```

### Task 6: Add generation APIs and bounded step runner

**Files:**
- Create: `server/features/generation/step-runner.ts`
- Create: `server/features/generation/generation.service.ts`
- Create: `server/api/admin/generations/index.post.ts`
- Create: `server/api/admin/generations/[id].get.ts`
- Create: `server/api/admin/generations/[id]/candidate.post.ts`
- Create: `server/api/admin/generations/[id]/steps/next.post.ts`
- Create: `server/api/admin/generations/[id]/retry.post.ts`
- Create: `server/api/admin/generations/[id]/cancel.post.ts`
- Create: `tests/nuxt/generation-api.test.ts`

- [ ] **Step 1: Write failing API tests**

Assert admin authorization, PostgreSQL-backed rate limiting, Zod input parsing, one-step-per-request execution, confirmed candidate requirement, completed-step idempotency, lease conflict 409, retry limit and cancellation.

- [ ] **Step 2: Implement the step registry**

```ts
const handlers: Record<StepKey, GenerationStepHandler> = {
  identify: identifyWork,
  sources: collectSources,
  characters: extractCharacters,
  relationships: extractRelationships,
  reconcile: reconcileEntities,
  draft: createDraft
}
```

- [ ] **Step 3: Implement HTTP mapping**

Return 202 with current run state while work remains, 200 when complete, 409 for an active lease, 422 for blocked administrator decisions and sanitized 502 errors for provider failures.

- [ ] **Step 4: Run tests**

Run: `pnpm test -- tests/nuxt/generation-api.test.ts`

Expected: all API state-machine tests PASS.

- [ ] **Step 5: Commit**

```bash
git add server/features/generation/step-runner.ts server/features/generation/generation.service.ts server/api/admin/generations tests/nuxt/generation-api.test.ts
git commit -m "feat(ai): expose recoverable generation workflow"
```

### Task 7: Implement AI-assisted updates as GraphPatch proposals

**Files:**
- Create: `server/features/generation/graph-patch.ts`
- Create: `server/features/generation/update-generation.service.ts`
- Create: `tests/unit/generation/graph-patch.test.ts`
- Create: `tests/integration/ai-update-revision.test.ts`

- [ ] **Step 1: Write failing GraphPatch tests**

Test add/update/remove operations, missing targets, duplicate additions, endpoint rewrites, evidence requirements, base revision conflict and deterministic application order.

- [ ] **Step 2: Define the discriminated patch schema**

```ts
export const graphPatchOperationSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('addCharacter'), value: characterProposalSchema }),
  z.object({ op: z.literal('updateCharacter'), key: z.string(), changes: characterChangesSchema }),
  z.object({ op: z.literal('addRelationship'), value: relationshipProposalSchema }),
  z.object({ op: z.literal('updateRelationship'), key: z.string(), changes: relationshipChangesSchema }),
  z.object({ op: z.literal('removeRelationship'), key: z.string(), evidenceIds: z.array(z.string()).min(1) })
])
```

- [ ] **Step 3: Apply patches only to a cloned draft**

The service clones the selected published revision, validates every operation against the clone, writes a diff-ready draft and never mutates the source revision.

- [ ] **Step 4: Run tests**

Run: `pnpm test -- tests/unit/generation/graph-patch.test.ts tests/integration/ai-update-revision.test.ts`

Expected: tests PASS and conflict leaves both source and draft unchanged.

- [ ] **Step 5: Commit**

```bash
git add server/features/generation/graph-patch.ts server/features/generation/update-generation.service.ts tests/unit/generation/graph-patch.test.ts tests/integration/ai-update-revision.test.ts
git commit -m "feat(ai): propose versioned graph updates"
```

### Task 8: Build the generation management UI

**Files:**
- Modify: `app/pages/admin/works/new.vue`
- Create: `app/pages/admin/generations/[runId].vue`
- Create: `app/components/admin/generation/WorkCandidatePicker.vue`
- Create: `app/components/admin/generation/GenerationProgress.vue`
- Create: `app/components/admin/generation/GenerationStepError.vue`
- Create: `app/components/admin/generation/GeneratedDraftSummary.vue`
- Create: `tests/nuxt/generation-page.test.ts`

- [ ] **Step 1: Write failing UI tests**

Test candidate disambiguation, stage labels, safe resume after reload, retry controls, provider error text without secrets, cancellation, token/source/entity summary and link to the created draft.

- [ ] **Step 2: Implement the candidate gate**

The next-step button remains disabled until the administrator selects and confirms one candidate. Show medium, year, creator, region and source URLs.

- [ ] **Step 3: Implement polling without duplicate execution**

Only one client request calls `steps/next`; status polling uses GET. Disable execution controls while a request is pending and honor server 409 lease responses.

- [ ] **Step 4: Implement recoverable error UI**

Show saved progress, typed error code, current attempt count, retry-current-step, cancel and change-provider actions. Do not render raw provider response bodies.

- [ ] **Step 5: Run tests and build**

Run: `pnpm test -- tests/nuxt/generation-page.test.ts && pnpm build`

Expected: UI tests PASS and build exits 0.

- [ ] **Step 6: Commit**

```bash
git add app/pages/admin app/components/admin/generation tests/nuxt/generation-page.test.ts
git commit -m "feat(admin): add AI generation workspace"
```

### Task 9: Verify full creation, recovery and update flows

**Files:**
- Create: `tests/e2e/ai-generation.spec.ts`
- Create: `tests/e2e/ai-generation-recovery.spec.ts`
- Create: `server/utils/generation-logger.ts`
- Modify: `.env.example`

- [ ] **Step 1: Add deterministic E2E fixtures**

Configure fake providers in test runtime. One fixture succeeds; another fails once during relationship extraction, then succeeds on retry.

- [ ] **Step 2: Test new-work generation**

Log in, search an ambiguous title, confirm one candidate, execute all stages, review generated entities, confirm them, save layout, publish V1 and verify the public graph.

- [ ] **Step 3: Test recovery**

Fail relationship extraction, reload the browser, assert earlier steps remain complete, retry only that stage and finish without duplicate characters or sources.

- [ ] **Step 4: Test update generation**

Start from V1, generate a GraphPatch, review the diff, publish V2 and verify V1 remains immutable.

- [ ] **Step 5: Add sanitized operational logging**

Log run ID, step key, provider, duration, retries, token usage, source/entity counts and error code. Explicitly omit prompts, secrets, full fetched text, passwords and session values.

- [ ] **Step 6: Run final verification**

Run:

```bash
pnpm test
pnpm test:e2e
pnpm build
```

Expected: all unit, integration, Nuxt and E2E tests PASS; production build exits 0.

- [ ] **Step 7: Commit**

```bash
git add tests/e2e/ai-generation* server/utils/generation-logger.ts .env.example
git commit -m "test(ai): verify generation and recovery flows"
```

## Phase completion gate

Run the full suite with fake providers, then perform one explicitly approved development-only real-provider smoke run. Confirm no AI endpoint is public, no AI output can publish directly, every generated relationship has evidence, failed steps resume from checkpoints, and all provider secrets remain server-only.
