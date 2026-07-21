# Foundation and Public Graph Implementation Plan

**Status:** Completed. The public snapshot, spoiler projection, interactive graph, semantic fallback, revision-consistent details, performance fixture, and responsive E2E coverage are present in `main`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a production-shaped public Nuxt page that reads a published PostgreSQL snapshot, applies spoiler-safe projection, and renders a stable Cytoscape relationship graph with an accessible list fallback.

**Architecture:** Domain schemas and projection functions remain framework-independent. A public repository returns `WorkGraphDTO`; the client projects it into a selected story state and converts it through a dedicated Cytoscape adapter. The graph renderer is client-only, while the Nuxt page shell and list fallback remain SSR-compatible.

**Tech Stack:** Nuxt 4, Vue 3, Nuxt UI 4, TypeScript, Tailwind CSS, Cytoscape.js, Zod, PostgreSQL, Drizzle ORM, Vitest, Nuxt Test Utils, Playwright

---

**Depends on:** `docs/superpowers/specs/2026-07-20-relationship-diagram-design.md`

## File map

```text
app/
  app.vue                              Nuxt UI application shell
  app.config.ts                        Theme tokens
  assets/css/main.css                  Global layout and graph sizing
  components/relationship/
    RelationshipGraph.client.vue       Cytoscape lifecycle only
    GraphToolbar.vue                   Search, view and filters
    SpoilerControl.vue                 Progress/full-mode control
    GraphDetailsDrawer.vue             Selected node/edge details
    GraphListFallback.vue              Keyboard-accessible list view
  composables/
    useGraphViewState.ts                URL/local-storage view state
  features/graph/
    graph.schema.ts                     Shared Zod schemas and types
    projection.ts                       Spoiler/filter/focus projection
    cytoscape-elements.ts               ProjectedGraph → elements
    cytoscape-styles.ts                 Cytoscape stylesheet
  pages/
    index.vue                           Published work catalogue
    works/[slug].vue                    Public graph composition
server/
  api/works/index.get.ts                Published work catalogue API
  api/works/[slug]/graph.get.ts         Published graph API
  api/works/[slug]/characters/[key].get.ts
  api/works/[slug]/relationships/[key].get.ts
  database/client.ts                    Drizzle connection
  database/schema.ts                    Public graph tables
  features/works/public-work.repository.ts
  utils/http-cache.ts                   Revision ETag helpers
tests/
  unit/graph/*.test.ts
  integration/public-work.repository.test.ts
  nuxt/public-graph-page.test.ts
  e2e/public-graph.spec.ts
  fixtures/fictional-work.ts
compose.yaml                            Local PostgreSQL service
```

### Task 1: Establish test and runtime dependencies

**Files:**
- Modify: `package.json`
- Modify: `nuxt.config.ts`
- Create: `vitest.config.ts`
- Create: `tests/setup/smoke.test.ts`
- Create: `compose.yaml`

- [x] **Step 1: Install runtime packages**

Run:

```bash
pnpm add cytoscape zod drizzle-orm postgres @takumi-rs/core@rc
pnpm add -D drizzle-kit vitest @nuxt/test-utils @vue/test-utils happy-dom @playwright/test vue-tsc
```

Expected: dependencies resolve and `pnpm-lock.yaml` changes without peer dependency errors.

- [x] **Step 2: Add test and database scripts**

Add to `package.json`:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "nuxt typecheck",
    "test:e2e": "playwright test",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate"
  }
}
```

- [x] **Step 3: Create a minimal Vitest configuration and smoke test**

```ts
// vitest.config.ts
import { defineVitestConfig } from '@nuxt/test-utils/config'

export default defineVitestConfig({
  test: { environment: 'happy-dom' }
})
```

```ts
// tests/setup/smoke.test.ts
import { describe, expect, it } from 'vitest'

describe('test setup', () => {
  it('runs TypeScript tests', () => expect(true).toBe(true))
})
```

- [x] **Step 4: Enable the application stylesheet**

Set `css: ['~/assets/css/main.css']` in `nuxt.config.ts` and create:

```css
/* app/assets/css/main.css */
@import "tailwindcss";

html, body, #__nuxt { min-height: 100%; }
```

- [x] **Step 5: Verify the baseline**

Create the local database service:

```yaml
# compose.yaml
services:
  db:
    image: postgres:17-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: relationship_diagram
    ports:
      - "127.0.0.1:5432:5432"
    volumes:
      - "./docker/postgres/init-test-database.sql:/docker-entrypoint-initdb.d/01-create-test-database.sql:ro"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d relationship_diagram"]
      interval: 2s
      timeout: 2s
      retries: 15
```

Create the isolated integration database on first container initialization:

```sql
-- docker/postgres/init-test-database.sql
CREATE DATABASE relationship_diagram_test;
```

Run: `pnpm test && pnpm typecheck && pnpm build`

Expected: one passing test, a successful semantic typecheck, and a successful Nuxt production build.

- [x] **Step 6: Commit**

```bash
git add package.json pnpm-lock.yaml nuxt.config.ts vitest.config.ts app/assets/css/main.css tests/setup/smoke.test.ts compose.yaml
git commit -m "build: add graph and test foundations"
```

### Task 2: Define the graph contract and spoiler projection

**Files:**
- Create: `app/features/graph/graph.schema.ts`
- Create: `app/features/graph/projection.ts`
- Create: `tests/fixtures/fictional-work.ts`
- Create: `tests/unit/graph/projection.test.ts`

- [x] **Step 1: Write failing projection tests**

```ts
// tests/unit/graph/projection.test.ts
import { describe, expect, it } from 'vitest'
import { projectGraph } from '~/features/graph/projection'
import { fictionalWork } from '../../fixtures/fictional-work'

describe('projectGraph', () => {
  it('hides unrevealed characters and inactive relationships in progress mode', () => {
    const graph = projectGraph(fictionalWork, { mode: 'progress', unit: 2 })
    expect(graph.characters.map(item => item.key)).toEqual(['aria', 'borin'])
    expect(graph.relationships.map(item => item.key)).toEqual(['aria:friend:borin'])
  })

  it('shows every historical relationship in full mode', () => {
    const graph = projectGraph(fictionalWork, { mode: 'full', unit: 1 })
    expect(graph.characters).toHaveLength(3)
    expect(graph.relationships).toHaveLength(2)
  })
})
```

- [x] **Step 2: Run the test to verify failure**

Run: `pnpm test -- tests/unit/graph/projection.test.ts`

Expected: FAIL because `projectGraph` and graph schemas do not exist.

- [x] **Step 3: Implement shared schemas**

Define Zod schemas and inferred types for `WorkGraphDTO`, faction, character, relationship, layout and view state in `graph.schema.ts`. Use these exact relationship fields:

```ts
export const relationshipSchema = z.object({
  key: z.string().min(1),
  sourceKey: z.string().min(1),
  targetKey: z.string().min(1),
  type: z.enum(['family', 'romance', 'friend', 'enemy', 'mentor', 'loyalty', 'control', 'other']),
  label: z.string().min(1),
  directed: z.boolean(),
  strength: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  activeFrom: z.number().int().positive(),
  activeTo: z.number().int().positive().optional(),
  revealedAt: z.number().int().positive(),
  summary: z.string().optional()
})
```

- [x] **Step 4: Implement minimal projection**

```ts
export function projectGraph(graph: WorkGraphDTO, state: GraphViewState): ProjectedGraph {
  const characters = state.mode === 'full'
    ? graph.characters
    : graph.characters.filter(character => character.revealedAt <= state.unit)
  const visible = new Set(characters.map(character => character.key))
  const relationships = graph.relationships.filter((relationship) => {
    if (!visible.has(relationship.sourceKey) || !visible.has(relationship.targetKey)) return false
    if (state.mode === 'full') return true
    return relationship.revealedAt <= state.unit
      && relationship.activeFrom <= state.unit
      && (relationship.activeTo === undefined || relationship.activeTo >= state.unit)
  })
  return {
    ...graph,
    characters,
    relationships,
    projection: { mode: state.mode, unit: state.unit }
  }
}
```

`ProjectedGraph` is branded and retains readonly `projection.mode` and `projection.unit` metadata. Consumers use that context for display-only state, such as rendering a relationship as historical, while raw `WorkGraphDTO` remains projection-free.

- [x] **Step 5: Add faction, relation-type and one-hop focus cases**

Extend the failing tests first, then add optional `factionKeys`, `relationshipTypes` and `focusCharacterKey` fields to `GraphViewState`. Focus keeps the selected person plus direct neighbors and only connecting edges.

- [x] **Step 6: Run unit tests**

Run: `pnpm test -- tests/unit/graph/projection.test.ts`

Expected: all projection cases PASS.

- [x] **Step 7: Commit**

```bash
git add app/features/graph tests/fixtures/fictional-work.ts tests/unit/graph/projection.test.ts
git commit -m "feat(graph): add typed spoiler projection"
```

### Task 3: Convert projected data to Cytoscape elements

**Files:**
- Create: `app/features/graph/cytoscape-elements.ts`
- Create: `app/features/graph/cytoscape-styles.ts`
- Create: `tests/unit/graph/cytoscape-elements.test.ts`

- [x] **Step 1: Write contract tests**

Test that all element IDs are unique, every edge endpoint exists, faction mode creates valid compound parents, free mode omits parents, and saved positions use bare character stable keys (for example, `aria`). Cytoscape character element IDs use `character:<key>`.

```ts
const projected = projectGraph(fictionalWork, { mode: 'full', unit: 1 })
const result = toCytoscapeElements(projected, { layoutMode: 'faction' })
const ids = result.map(element => element.data.id)
expect(new Set(ids).size).toBe(ids.length)
for (const edge of result.filter(item => item.group === 'edges')) {
  expect(ids).toContain(edge.data.source)
  expect(ids).toContain(edge.data.target)
}
```

- [x] **Step 2: Verify the contract test fails**

Run: `pnpm test -- tests/unit/graph/cytoscape-elements.test.ts`

Expected: FAIL because the adapter does not exist.

- [x] **Step 3: Implement the adapter**

Create faction nodes as `faction:<key>`, character nodes as `character:<key>`, and edges as `relationship:<key>`. Return Cytoscape `ElementDefinition[]`; never place evidence or long summaries in `data`.

```ts
const characterNode = {
  group: 'nodes' as const,
  data: {
    id: `character:${character.key}`,
    kind: 'character',
    characterKey: character.key,
    label: character.name,
    parent: layoutMode === 'faction' && character.factionKey
      ? `faction:${character.factionKey}`
      : undefined
  },
  position: graph.layout?.positions[character.key]
}
```

- [x] **Step 4: Define graph styles as data-driven selectors**

Export a Cytoscape stylesheet with selectors for character, faction, edge relation types, directed arrows, historical edges, selected and muted classes. Do not hard-code generated classes in database records.

- [x] **Step 5: Run tests**

Run: `pnpm test -- tests/unit/graph/cytoscape-elements.test.ts`

Expected: all adapter contract tests PASS.

- [x] **Step 6: Commit**

```bash
git add app/features/graph/cytoscape-* tests/unit/graph/cytoscape-elements.test.ts
git commit -m "feat(graph): add Cytoscape element adapter"
```

### Task 4: Add PostgreSQL schema and published snapshot repository

**Files:**
- Create: `drizzle.config.ts`
- Create: `server/database/client.ts`
- Create: `server/database/schema.ts`
- Create: `server/plugins/database.ts`
- Create: `server/features/works/public-work.repository.ts`
- Create: `tests/integration/public-work.repository.test.ts`
- Create: `tests/unit/database/client.test.ts`
- Create: `docker/postgres/init-test-database.sql`
- Create: `.env.example`
- Modify: `compose.yaml`

- [x] **Step 1: Write a repository integration test**

Using `TEST_DATABASE_URL`, insert one work with a draft and published revision. Assert `getPublishedGraphBySlug()` returns only the revision referenced by `currentPublishedRevisionId` and maps stable keys into `WorkGraphDTO`.

Start PostgreSQL first with `docker compose up -d db` and wait for the health check to report healthy.

- [x] **Step 2: Run it to verify failure**

Run: `TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test pnpm test tests/integration/public-work.repository.test.ts`

Expected: FAIL because schema and repository do not exist.

- [x] **Step 3: Define tables and constraints**

Create Drizzle tables for `works`, `workRevisions`, `factions`, `characters`, `relationships` and `graphLayouts`. Include unique constraints on `(revisionId, stableKey)` and a nullable self-consistent `currentPublishedRevisionId` foreign key added through migration ordering.

- [x] **Step 4: Implement the repository mapper**

```ts
export async function getPublishedGraphBySlug(slug: string): Promise<WorkGraphDTO | null> {
  const work = await findPublishedWork(slug)
  if (!work?.currentPublishedRevisionId) return null
  const snapshot = await loadSnapshot(work.currentPublishedRevisionId)
  return workGraphSchema.parse(mapSnapshotToDto(work, snapshot))
}
```

- [x] **Step 5: Generate and apply migrations**

Run:

```bash
pnpm db:generate
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram pnpm db:migrate
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test pnpm db:migrate
```

Expected: migration creates all six tables and constraints.

- [x] **Step 6: Run the integration test**

Expected: PASS and drafts never appear in the returned DTO.

- [x] **Step 7: Commit**

```bash
git add drizzle.config.ts server/database server/features/works tests/integration .env.example drizzle
git commit -m "feat(data): add published graph repository"
```

### Task 5: Expose cacheable public APIs

**Files:**
- Create: `server/api/works/index.get.ts`
- Create: `server/api/works/[slug]/graph.get.ts`
- Create: `server/api/works/[slug]/characters/[key].get.ts`
- Create: `server/api/works/[slug]/relationships/[key].get.ts`
- Create: `server/utils/http-cache.ts`
- Create: `tests/nuxt/public-graph-api.test.ts`

- [x] **Step 1: Write failing Nuxt endpoint tests**

Mock the repository and assert unpublished works return 404, graph responses include `schemaVersion` and an ETag derived from revision ID, and details do not expose AI logs.

- [x] **Step 2: Verify failure**

Run: `pnpm test -- tests/nuxt/public-graph-api.test.ts`

Expected: FAIL with missing routes.

- [x] **Step 3: Implement handlers**

```ts
export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')!
  const graph = await getPublishedGraphBySlug(slug)
  if (!graph) throw createError({ statusCode: 404, statusMessage: 'Work not found' })
  setHeader(event, 'ETag', `\"revision-${graph.revision.id}\"`)
  setHeader(event, 'Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  return graph
})
```

- [x] **Step 4: Run API tests and build**

Run: `pnpm test -- tests/nuxt/public-graph-api.test.ts && pnpm build`

Expected: PASS and successful build.

- [x] **Step 5: Commit**

```bash
git add server/api server/utils/http-cache.ts tests/nuxt/public-graph-api.test.ts
git commit -m "feat(api): expose published graph endpoints"
```

### Task 6: Render the client-only graph component

**Files:**
- Create: `app/components/relationship/RelationshipGraph.client.vue`
- Create: `tests/nuxt/relationship-graph.test.ts`

- [x] **Step 1: Write a failing component lifecycle test**

Mock `cytoscape`, mount the component, and assert initialization receives the adapted elements once, prop changes batch-replace elements, selection emits `select-character`/`select-relationship`, and unmount calls `destroy()`.

- [x] **Step 2: Verify failure**

Run: `pnpm test -- tests/nuxt/relationship-graph.test.ts`

Expected: FAIL because the component is missing.

- [x] **Step 3: Implement the focused renderer**

The component accepts `graph`, `layoutMode`, `selectedKey` and emits selection events. Initialize Cytoscape only in `onMounted`; use `cy.batch()` for updates and call `cy.destroy()` in `onBeforeUnmount`.

- [x] **Step 4: Add stable-layout behavior**

Use `preset` when saved positions exist. Run the selected auto-layout only when positions are absent or the administrator explicitly requests relayout; never rerun on story-unit changes.

- [x] **Step 5: Run tests**

Run: `pnpm test -- tests/nuxt/relationship-graph.test.ts`

Expected: PASS with one initialization and one destroy call.

- [x] **Step 6: Commit**

```bash
git add app/components/relationship/RelationshipGraph.client.vue tests/nuxt/relationship-graph.test.ts
git commit -m "feat(graph): render interactive Cytoscape canvas"
```

### Task 7: Build the spoiler-safe public page

**Files:**
- Modify: `app/app.vue`
- Create: `app/app.config.ts`
- Create: `app/pages/index.vue`
- Create: `app/pages/works/[slug].vue`
- Create: `app/components/relationship/GraphToolbar.vue`
- Create: `app/components/relationship/SpoilerControl.vue`
- Create: `app/composables/useGraphViewState.ts`
- Create: `tests/nuxt/public-graph-page.test.ts`

- [x] **Step 1: Write failing state tests**

Assert the composable initializes progress mode safely, bounds unit to `1..totalUnits`, persists only progress selection to local storage, requires explicit confirmation before full mode, and syncs `unit`, `focus` and `layout` with route query.

- [x] **Step 2: Verify failure**

Run: `pnpm test -- tests/nuxt/public-graph-page.test.ts`

Expected: FAIL because page state and components are absent.

- [x] **Step 3: Implement view state**

```ts
export interface PublicGraphState {
  mode: 'progress' | 'full'
  unit: number
  focusCharacterKey?: string
  layoutMode: 'faction' | 'free'
  relationshipTypes: RelationshipType[]
  factionKeys: string[]
}
```

Expose `confirmFullMode()` separately from the setter so UI cannot bypass confirmation accidentally.

- [x] **Step 4: Compose the page with Nuxt UI**

Load `/api/works/:slug/graph`, parse through `workGraphSchema`, project it with `projectGraph`, and pass the result to `<RelationshipGraph>`. Render loading, 404 and retry states without replacing the entire page shell.

- [x] **Step 5: Add responsive toolbar and story control**

Use Nuxt UI form controls and modal confirmation. On narrow screens, wrap controls and keep the graph canvas at a bounded responsive height rather than viewport-fixed height.

- [x] **Step 6: Run page tests and build**

Run: `pnpm test -- tests/nuxt/public-graph-page.test.ts && pnpm build`

Expected: tests PASS and SSR build does not access `window` or Cytoscape.

- [x] **Step 7: Commit**

```bash
git add app/app.vue app/app.config.ts app/pages app/components/relationship/GraphToolbar.vue app/components/relationship/SpoilerControl.vue app/composables tests/nuxt/public-graph-page.test.ts
git commit -m "feat(public): add spoiler-safe graph explorer"
```

### Task 8: Add details, accessible fallback, E2E and performance checks

**Files:**
- Create: `app/components/relationship/GraphDetailsDrawer.vue`
- Create: `app/components/relationship/GraphListFallback.vue`
- Create: `tests/e2e/public-graph.spec.ts`
- Create: `tests/performance/graph-projection.test.ts`
- Create: `playwright.config.ts`

- [x] **Step 1: Write failing component and E2E assertions**

Verify keyboard users can select a person from a semantic list, relation evidence links have visible labels, mobile details use a drawer, full-mode requires confirmation, and changing units does not change saved positions.

- [x] **Step 2: Implement lazy details and list fallback**

Fetch character or relationship detail only after selection. Render real headings, buttons and lists; do not use `v-html` for summaries or evidence.

- [x] **Step 3: Add the 100-person/500-edge performance fixture**

```ts
it('projects the reference graph within the budget', () => {
  const started = performance.now()
  projectGraph(referenceGraph, { mode: 'progress', unit: 20 })
  expect(performance.now() - started).toBeLessThan(100)
})
```

- [x] **Step 4: Run complete verification**

Run:

```bash
pnpm test
pnpm test:e2e
pnpm build
```

Expected: all suites pass, public graph E2E passes at desktop and mobile viewport, and build exits 0.

- [x] **Step 5: Commit**

```bash
git add app/components/relationship/GraphDetailsDrawer.vue app/components/relationship/GraphListFallback.vue tests/e2e tests/performance playwright.config.ts
git commit -m "feat(public): add accessible graph details"
```

## Phase completion gate

Run `pnpm test && pnpm test:e2e && pnpm build`, inspect the public page with the 100/500 fixture, and verify `git status --short` is clean. Do not begin the admin plan until the published snapshot contract and Cytoscape adapter tests are stable.

**Completion evidence:** The current repository passes 130 Vitest tests and 9 Playwright scenarios across desktop, tablet, and mobile. The production build succeeds, the public graph contract is now version 2 with both saved layouts, and Cytoscape remains isolated in a lazy-loaded chunk.
