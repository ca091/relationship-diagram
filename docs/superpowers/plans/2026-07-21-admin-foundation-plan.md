# Admin Foundation Implementation Plan

**Status:** Completed on 2026-07-21. Implemented by commits `417e80d`, `294d91d`, `7446966`, `5f56e62`, and `df5d3bc`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the public graph contract, establish CI quality gates, and add secure single-administrator authentication without changing published-content behavior.

**Architecture:** The graph contract moves to schema version 2 so both saved layouts survive the repository/API boundary. Better Auth is mounted through Nitro, while a server-only guard and PostgreSQL rate limiter protect management routes; no content mutation API is introduced in this phase.

**Tech Stack:** Nuxt 4, Vue 3, TypeScript, Zod, Cytoscape.js, Better Auth, Drizzle ORM, PostgreSQL, Vitest, Playwright, GitHub Actions

---

**Depends on:** `docs/superpowers/specs/2026-07-21-admin-content-operations-design.md`

## File map

```text
app/features/graph/graph.schema.ts            WorkGraphDTO v2 and dual layouts
app/features/graph/cytoscape-elements.ts       Select positions for the active layout
app/components/relationship/RelationshipGraph.client.vue
                                                Lazy Cytoscape runtime loading
app/lib/auth-client.ts                         Typed Better Auth Vue client
app/middleware/admin.ts                        Admin-page navigation guard
app/pages/admin/login.vue                      Single-admin sign-in page
server/database/auth-schema.ts                 Better Auth generated Drizzle tables
server/database/schema.ts                      Re-export auth tables and rate buckets
server/auth/auth.ts                            Better Auth server configuration
server/api/auth/[...all].ts                    Nitro auth handler
server/utils/require-admin.ts                  Server authorization boundary
server/utils/rate-limit.ts                     PostgreSQL-backed fixed-window limiter
scripts/create-admin.ts                        Idempotent administrator bootstrap
.github/workflows/ci.yml                       Type, lint, test, build and E2E gates
```

### Task 1: Upgrade the public graph contract to dual layouts

**Files:**
- Modify: `app/features/graph/graph.schema.ts`
- Modify: `app/features/graph/graph-contract.typecheck.d.ts`
- Modify: `app/features/graph/cytoscape-elements.ts`
- Modify: `app/features/graph/cytoscape-elements.typecheck.d.ts`
- Modify: `server/features/works/public-work.repository.ts`
- Modify: `tests/fixtures/fictional-work.ts`
- Modify: `tests/unit/graph/projection.test.ts`
- Modify: `tests/unit/graph/cytoscape-elements.test.ts`
- Modify: `tests/integration/public-work.repository.test.ts`
- Modify: `tests/nuxt/public-graph-api.test.ts`
- Modify: `tests/e2e/global-setup.ts`

- [x] **Step 1: Write failing v2 contract and repository tests**

Add assertions that version 1 is rejected, both layout rows are returned, and each rendering mode chooses its own positions:

```ts
expect(workGraphSchema.safeParse({ ...fictionalWork, schemaVersion: 1 }).success).toBe(false)
expect(graph.layouts.faction?.positions.aria).toEqual({ x: 20, y: 30 })
expect(graph.layouts.free?.positions.aria).toEqual({ x: 120, y: 130 })
expect(toCytoscapeElements(graph, { layoutMode: 'free' })[0]?.position)
  .toEqual({ x: 120, y: 130 })
```

- [x] **Step 2: Run the focused tests and confirm failure**

Run:

```bash
pnpm test -- tests/unit/graph/projection.test.ts tests/unit/graph/cytoscape-elements.test.ts tests/integration/public-work.repository.test.ts tests/nuxt/public-graph-api.test.ts
```

Expected: FAIL because `schemaVersion` is still 1 and `WorkGraphDTO` has singular `layout`.

- [x] **Step 3: Define the v2 layout contract**

Replace the singular layout schema with:

```ts
export const positionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite()
})

export const layoutPositionsSchema = z.record(z.string().min(1), positionSchema)

export const layoutsSchema = z.object({
  faction: z.object({ positions: layoutPositionsSchema }).optional(),
  free: z.object({ positions: layoutPositionsSchema }).optional()
})

const workGraphBaseSchema = z.object({
  schemaVersion: z.literal(2),
  work: z.object({
    id: z.string().min(1),
    slug: z.string().min(1),
    title: z.string().min(1),
    unitType: z.enum(['episode', 'chapter']),
    totalUnits: z.number().int().positive()
  }),
  revision: z.object({
    id: z.string().min(1),
    version: z.number().int().positive()
  }),
  factions: z.array(factionSchema),
  characters: z.array(characterSchema),
  relationships: z.array(relationshipSchema),
  layouts: layoutsSchema
})
```

Export `Layouts = DeepReadonly<z.infer<typeof layoutsSchema>>` and remove the old `Layout` export after all callers compile.

- [x] **Step 4: Map and consume both layouts**

In the repository, replace layout preference logic with:

```ts
const mappedLayouts = Object.fromEntries(layoutRows.map(row => [
  row.mode,
  { positions: row.positions }
])) as Partial<Record<'faction' | 'free', { positions: GraphPositions }>>
```

In the current `workGraphSchema.parse()` argument, change `schemaVersion: 1` to `schemaVersion: 2`, delete the singular conditional `layout` property, and add `layouts: mappedLayouts` after `relationships`.

In the Cytoscape adapter, resolve positions with:

```ts
const savedPositions = graph.layouts[options.layoutMode]?.positions
const position = savedPositions?.[character.key]
```

Update `RelationshipGraph.client.vue` completeness checks to use the same active layout.

- [x] **Step 5: Update fixtures and run all non-E2E tests**

Update every graph literal to `schemaVersion: 2`. Convert the shared fictional fixture to this exact shape:

```ts
layouts: {
  faction: {
    positions: {
      aria: { x: 20, y: 30 },
      borin: { x: 120, y: 30 },
      cato: { x: 220, y: 30 }
    }
  },
  free: {
    positions: {
      aria: { x: 120, y: 130 },
      borin: { x: 220, y: 130 },
      cato: { x: 320, y: 130 }
    }
  }
}
```

Run: `pnpm typecheck && pnpm test`

Expected: typecheck exits 0 and all Vitest files pass.

- [x] **Step 6: Commit**

```bash
git add app/features/graph app/components/relationship/RelationshipGraph.client.vue server/features/works/public-work.repository.ts tests
git commit -m "feat(graph): support saved positions for both layouts"
```

### Task 2: Add deterministic quality gates and lazy graph loading

**Files:**
- Modify: `package.json`
- Modify: `nuxt.config.ts`
- Modify: `app/components/relationship/RelationshipGraph.client.vue`
- Modify: `tests/nuxt/relationship-graph.test.ts`
- Create: `.github/workflows/ci.yml`

- [x] **Step 1: Add a failing lazy-load lifecycle assertion**

Mock a deferred Cytoscape loader and assert unmount-before-resolution does not initialize a core:

```ts
const deferred = Promise.withResolvers<typeof import('cytoscape')>()
vi.mock('cytoscape', () => deferred.promise)
const wrapper = mount(RelationshipGraph, { props: graphProps })
wrapper.unmount()
deferred.resolve(cytoscapeModuleStub)
await flushPromises()
expect(cytoscapeMock).not.toHaveBeenCalled()
```

- [x] **Step 2: Verify the lifecycle test fails**

Run: `pnpm test -- tests/nuxt/relationship-graph.test.ts`

Expected: FAIL because Cytoscape is imported eagerly.

- [x] **Step 3: Load Cytoscape only after mount**

Keep types as type-only imports and guard the asynchronous initialization:

```ts
import type cytoscape from 'cytoscape'

let disposed = false

onMounted(async () => {
  const { default: createCytoscape } = await import('cytoscape')
  if (disposed || !graphContainer.value) return
  graphCore = createCytoscape({
    container: graphContainer.value,
    elements: toCytoscapeElements(props.graph, { layoutMode: props.layoutMode }),
    style: cytoscapeStyles,
    layout: layoutFor(props.graph, props.layoutMode)
  })
  graphCore.on(interactionEvents, interactionSelector, handleInteraction)
  syncSelection()
})

onBeforeUnmount(() => {
  disposed = true
  const core = graphCore
  if (!core) return
  core.off(interactionEvents, interactionSelector, handleInteraction)
  core.destroy()
  graphCore = undefined
})
```

- [x] **Step 4: Add lint, local icons and explicit SEO configuration**

Add `"lint": "eslint ."` to `package.json`, install `@iconify-json/lucide` as a dev dependency, and configure:

```ts
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  modules: [
    '@nuxt/eslint',
    '@nuxt/image',
    '@nuxtjs/seo',
    '@nuxt/ui'
  ],
  icon: {
    clientBundle: { scan: true, sizeLimitKb: 256 },
    serverBundle: { collections: ['lucide'] }
  },
  ogImage: { enabled: false }
})
```

Keep OG Image disabled until a later iteration defines real social-image templates. Do not silence Rollup's chunk warning; verify lazy loading removes Cytoscape from the catalogue entry chunk.

- [x] **Step 5: Add CI with an isolated PostgreSQL database**

Create `.github/workflows/ci.yml` with Node 22, pnpm cache, a PostgreSQL 17 service whose database is `relationship_diagram_test`, and these commands in order:

```yaml
env:
  BETTER_AUTH_SECRET: ci-only-secret-with-at-least-32-characters
  BETTER_AUTH_URL: http://127.0.0.1:4173
  DATABASE_URL: postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test
  TEST_DATABASE_URL: postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test

- run: pnpm install --frozen-lockfile
- run: pnpm exec playwright install --with-deps chromium
- run: pnpm db:migrate
  env:
    DATABASE_URL: postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test
- run: pnpm lint
- run: pnpm typecheck
- run: pnpm test
- run: pnpm build
- run: pnpm test:e2e
  env:
    TEST_DATABASE_URL: postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test
```

- [x] **Step 6: Run the complete local gate**

Run:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

Expected: every command exits 0; build output has no missing Lucide or OG Image configuration warning.

- [x] **Step 7: Commit**

```bash
git add package.json pnpm-lock.yaml nuxt.config.ts app/components/relationship/RelationshipGraph.client.vue tests/nuxt/relationship-graph.test.ts .github/workflows/ci.yml
git commit -m "build: add deterministic project quality gates"
```

### Task 3: Configure Better Auth and bootstrap one administrator

**Files:**
- Modify: `package.json`
- Modify: `.env.example`
- Modify: `drizzle.config.ts`
- Modify: `server/database/schema.ts`
- Create: `server/database/auth-schema.ts`
- Create: `server/auth/auth.ts`
- Create: `server/api/auth/[...all].ts`
- Create: `app/lib/auth-client.ts`
- Create: `scripts/create-admin.ts`
- Create: `tests/nuxt/admin-auth.test.ts`

- [x] **Step 1: Install auth dependencies**

Run: `pnpm add better-auth @better-auth/drizzle-adapter`

Add `"admin:create": "tsx scripts/create-admin.ts"` and install `tsx` as a dev dependency.

- [x] **Step 2: Write failing authentication tests**

Test that sign-up is disabled, invalid credentials return an auth error, and a seeded admin can sign in and obtain a session:

```ts
const signUpResponse = await request('/api/auth/sign-up/email', { method: 'POST', body: user })
expect(signUpResponse.status).toBeGreaterThanOrEqual(400)
expect(signUpResponse.body.code).toBe('SIGNUP_DISABLED')
expect(await signIn({ email: adminEmail, password: 'wrong-password' })).toMatchObject({ status: 401 })
expect((await signIn({ email: adminEmail, password: adminPassword })).body.user.role).toBe('admin')
```

- [x] **Step 3: Verify auth tests fail**

Run: `pnpm test -- tests/nuxt/admin-auth.test.ts`

Expected: FAIL because the auth route and schema do not exist.

- [x] **Step 4: Configure Better Auth from server-only environment**

Create `server/auth/auth.ts`:

```ts
export const auth = betterAuth({
  appName: 'Relationship Diagram',
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(getDatabase(), { provider: 'pg', schema }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    autoSignIn: false
  },
  user: {
    additionalFields: {
      role: {
        type: ['user', 'admin'],
        required: true,
        defaultValue: 'user',
        input: false
      }
    }
  }
})
```

Mount it with `return auth.handler(toWebRequest(event))`. Create the Vue client with `createAuthClient()` plus `inferAdditionalFields<typeof auth>()`.

- [x] **Step 5: Generate and integrate the Drizzle auth schema**

Temporarily set `disableSignUp: false`, run `pnpm exec auth generate --config server/auth/auth.ts --output server/database/auth-schema.ts`, restore `disableSignUp: true`, and inspect the generated `user`, `session`, `account`, and `verification` tables. Re-export them from `server/database/schema.ts`; configure Drizzle Kit to read both schema files and generate a migration.

Run: `pnpm db:generate`

Expected: a migration containing the four auth tables and server-owned `role` column.

- [x] **Step 6: Implement idempotent bootstrap without public sign-up**

The script accepts `--email` and optional `--name`, reads the password from `ADMIN_BOOTSTRAP_PASSWORD`, refuses passwords outside Better Auth's 8–128 character bounds, checks for an existing user, and uses Better Auth's server password hashing path rather than storing plaintext. It then updates the server-owned role in a transaction:

```ts
const existingAdmin = await db.query.user.findFirst({ where: eq(user.role, 'admin') })
if (existingAdmin) throw new Error('Administrator already exists')
const password = process.env.ADMIN_BOOTSTRAP_PASSWORD
if (!password || password.length < 8 || password.length > 128) {
  throw new Error('ADMIN_BOOTSTRAP_PASSWORD must contain 8 to 128 characters')
}
const created = await bootstrapAuth.api.signUpEmail({ body: { email, password, name } })
await db.update(user).set({ role: 'admin' }).where(eq(user.id, created.user.id))
```

`bootstrapAuth` uses the same database configuration with sign-up enabled only inside the local script; it is never exported by a Nitro route. Never log the password.

- [x] **Step 7: Migrate and run auth tests**

Run:

```bash
pnpm db:migrate
pnpm test -- tests/nuxt/admin-auth.test.ts
pnpm typecheck
```

Expected: auth tests pass, public sign-up stays disabled, and typecheck exits 0.

- [x] **Step 8: Commit**

```bash
git add package.json pnpm-lock.yaml .env.example drizzle.config.ts drizzle server/auth server/api/auth server/database scripts/create-admin.ts app/lib/auth-client.ts tests/nuxt/admin-auth.test.ts
git commit -m "feat(auth): add single-administrator sessions"
```

### Task 4: Protect admin navigation and APIs with rate limits

**Files:**
- Modify: `server/database/schema.ts`
- Create: `server/utils/require-admin.ts`
- Create: `server/utils/rate-limit.ts`
- Create: `server/middleware/auth-rate-limit.ts`
- Create: `app/middleware/admin.ts`
- Create: `app/pages/admin/login.vue`
- Create: `tests/integration/rate-limit.test.ts`
- Create: `tests/nuxt/admin-authorization.test.ts`

- [x] **Step 1: Write failing authorization and limiter tests**

Cover missing session `401`, non-admin `403`, admin success, safe redirect handling, atomic limit exhaustion, and `Retry-After`:

```ts
await expect(requireAdmin(anonymousEvent)).rejects.toMatchObject({ statusCode: 401 })
await expect(requireAdmin(userEvent)).rejects.toMatchObject({ statusCode: 403 })
expect(await consumeRateLimit({ key: 'login:ip', limit: 2, windowSeconds: 60 })).toMatchObject({ allowed: true })
expect(await consumeRateLimit({ key: 'login:ip', limit: 2, windowSeconds: 60 })).toMatchObject({ allowed: false })
```

- [x] **Step 2: Verify focused tests fail**

Run: `pnpm test -- tests/integration/rate-limit.test.ts tests/nuxt/admin-authorization.test.ts`

Expected: FAIL because guards and rate-limit storage do not exist.

- [x] **Step 3: Add the fixed-window rate-limit table and service**

Define a table with unique `(bucketKey, windowStart)` and implement an atomic upsert that increments only while below the limit. Return `{ allowed, remaining, retryAfterSeconds }`; never rely on in-memory counters in serverless deployments.

```ts
export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}
```

Generate the migration and test simultaneous calls with `Promise.all`.

- [x] **Step 4: Implement the server guard and safe route middleware**

```ts
export async function requireAdmin(event: H3Event) {
  const session = await auth.api.getSession({ headers: event.headers })
  if (!session?.user) throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  if (session.user.role !== 'admin') throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  return session
}
```

The page middleware loads the session with `authClient.useSession(useFetch)` and redirects anonymous users to `/admin/login`. Preserve `to.fullPath` only when it starts with `/admin/`.

- [x] **Step 5: Build the login page**

Submit `authClient.signIn.email({ email, password })`, show a generic error, and navigate only to a validated internal redirect or `/admin/works`. Apply the login rate limit to `/api/auth/sign-in/email` through a Nitro middleware keyed by normalized IP.

- [x] **Step 6: Run the phase gate**

Run:

```bash
pnpm db:generate
pnpm db:migrate
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Expected: all commands exit 0; anonymous admin API tests return 401 and the login route is the only public admin page.

- [x] **Step 7: Commit**

```bash
git add server/database/schema.ts server/utils server/middleware app/middleware/admin.ts app/pages/admin/login.vue tests drizzle
git commit -m "feat(admin): protect management routes"
```

## Phase completion gate

Run the full Vitest, Playwright and production-build gate. Confirm public DTO v2 returns both layouts, the catalogue does not eagerly load Cytoscape, public sign-up is unavailable, exactly one bootstrapped administrator can sign in, and no management API trusts client-side middleware alone.

**Completion evidence:** ESLint and Nuxt typecheck pass; Vitest passes 14 files / 130 tests; the production build succeeds with Cytoscape in a separate dynamic chunk; Playwright passes 9 desktop, tablet, and mobile scenarios; `drizzle-kit check` reports a consistent migration history. Public sign-up remains disabled, database constraints enforce a single administrator, and `requireAdmin()` is the server authorization boundary.
