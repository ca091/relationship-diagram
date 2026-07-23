# Development Status

Updated: 2026-07-23

## Current Milestone

The Skill-driven snapshot workflow is functionally complete. The repository-local Skill researches a specific work or adaptation and generates a source-backed full snapshot; the deterministic CLI validates and calls the protected content API; the public application projects the current JSONB snapshot into `WorkGraphDTO` and renders it with Cytoscape.

The private `WorkSnapshotInput` contract, two-table JSONB baseline, atomic version repository, protected content API, `graph:data` CLI, repository Skill, and real browser closure are complete. Both loopback databases use the clean migration baseline.

The public work page now uses a dedicated full-viewport graph layout without a masthead. Its transparent, borderless, icon-first toolbar omits the repeated work title and keeps progress, visible counts, spoiler boundary, layout, semantic-list switch, fit action, and character/faction/relationship exploration directly available. Character and relationship selection opens a controlled Nuxt UI Slideover without implicitly changing focus projection; explicit character focus remains available in the detail record. Cytoscape responds to container resize, and `F` fits the visible graph unless an editable control has focus.

## Capability Matrix

| Area | Status | Evidence |
| --- | --- | --- |
| Public catalogue and graph | Complete | Full-screen workspace, transparent icon-first toolbar, always-visible exploration, current snapshot projection, spoiler controls, Slideover details, ETags, semantic list, responsive Cytoscape |
| Snapshot contract | Complete | Stable keys, references, sources, evidence, URL/text safety, byte/depth limits |
| JSONB database baseline | Complete | Two tables, immutable version rows, current pointer, cascade deletion |
| Public JSONB repository | Complete | Current snapshot join and private-to-public DTO mapper |
| Atomic content operations | Complete | Create, canonical hash no-op, replace, retention, history, permanent delete |
| Protected content API | Complete | Bearer key, 1 MiB/depth/schema checks, exact ETag and delete confirmation |
| `graph:data` CLI | Complete | Validate/list/get/create/update/delete/versions, `.env` precedence, remote-write and delete guards |
| Repository Codex Skill | Complete | Adaptation disambiguation, research/evidence policy, stable-key updates, temporary-file and write safeguards |
| Browser closure | Complete | CLI V1 create → Cytoscape 3/2 → V2 update 4/3 + new ETag → permanent delete |
| Real-work Skill smoke | Complete | *Pride and Prejudice* V1 → public DTO 8 characters/10 relationships → real Cytoscape 8/10 |

## Verification Evidence

- Legacy removal slice: ESLint passed; 5 public test files and 73 tests passed; Nuxt typecheck passed.
- Snapshot contract slice: 14 contract tests passed; 40 related graph tests passed.
- Database slice: migration applied to both loopback databases; `content-schema.test.ts` passed 2/2.
- Public JSONB slice: 6 focused files and 64 tests passed; Nuxt typecheck passed.
- Atomic repository slice: 3 focused files and 11 tests passed; Nuxt typecheck passed.
- Protected API slice: targeted ESLint passed; 3 focused files and 23 tests passed; Nuxt typecheck passed.
- CLI slice: targeted ESLint passed; 23 CLI/schema tests passed; Nuxt typecheck and real fixture validation passed.
- Browser closure slice: 39 component/page tests passed; desktop Chromium CRUD/render and existing public scenarios passed 3/3; targeted ESLint and Nuxt typecheck passed.
- Skill slice: the package test failed against the absent package, then 18 Skill/Schema tests passed; the example asset passed `graph:data validate`.
- Real-work smoke: the Skill produced 5 factions, 8 characters, 10 relationships, 4 sources, and 18 evidence links; public Schema validation passed without private fields; the browser reported 8 Cytoscape nodes, 10 edges, and a non-zero canvas.
- Final gates: ESLint passed; Nuxt typecheck passed; all 18 Vitest files and 148 tests passed; the production build completed; Playwright passed 7 scenarios with 2 intentional non-desktop CRUD skips.
- Parallel database tests now select only fixture-owned IDs/slugs, so an unrelated concurrent fixture cannot pollute catalogue assertions.
- Dependency audit removed unused Nuxt Image/SEO modules and optional peer installations. Tiptap remains only as an internal dependency shipped by the actively used Nuxt UI 4.10 package.
- Full-screen workspace slice: targeted ESLint passed; Nuxt typecheck passed; 6 focused files and 69 tests passed, covering theme tokens, fit/center, ResizeObserver, selection/focus separation, control deck, Slideover closure, and `F` shortcut guards.
- Full-screen workspace final gates: ESLint and Nuxt typecheck passed; all 20 Vitest files and 156 tests passed; the production build completed; Playwright passed 7 scenarios with 2 intentional non-desktop CRUD skips. Desktop browser inspection also verified the live 4-node/2-edge graph, control-deck expansion, labelled progress slider, Slideover focus restoration, and `F` shortcut without console errors.
- Compact toolbar slice: removed the masthead and kept brief information, reading boundary, display controls, and content exploration permanently available without reflowing the graph workspace.
- Icon-first toolbar slice: removed the repeated title, module headings, disclosure state, container surfaces, control backgrounds, borders, and shadows. Progress/count state, spoiler controls, display/layout actions, fit shortcut, and all exploration controls now share a wrapping command rail with accessible names, tooltips, and keyboard focus states.
- Icon-first toolbar final gates: full ESLint and Nuxt typecheck passed; all 20 Vitest files and 158 tests passed; the production build completed; Playwright passed 7 desktop/tablet/mobile scenarios with 2 intentional non-desktop CRUD skips. Live browser inspection measured a 28px desktop rail and confirmed transparent backgrounds, 0px borders, no container shadows, always-visible exploration, and an omitted visible work title.

## Current Database State

The development database contains the source-backed `pride-and-prejudice` V1 created by the live Skill smoke. The isolated E2E database retains no test fixture after teardown. The baseline is `drizzle/0000_content_snapshots.sql`.

## Completion State

The approved architecture adjustment is complete. Future content creation and updates should run through the repository Skill and `graph:data`; contract or rendering changes must update the Skill references and browser closure together.

See the [data design](superpowers/specs/2026-07-22-skill-driven-graph-data-design.md), [full-screen workspace design](superpowers/specs/2026-07-23-fullscreen-graph-workspace-design.md), [compact toolbar design](superpowers/specs/2026-07-23-compact-graph-toolbar-design.md), and [workspace implementation plan](superpowers/plans/2026-07-23-fullscreen-graph-workspace-plan.md).
