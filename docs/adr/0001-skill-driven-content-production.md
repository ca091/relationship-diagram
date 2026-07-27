# ADR-0001: Use a Skill-driven content production boundary

- Status: Accepted and implemented
- Date: 2026-07-22
- Last verified: 2026-07-27

## Context

Relationship data is not merely display configuration. A complete work needs an exact narrative scope, spoiler timing, stable identities, source records and evidence links. Letting a browser editor or an unconstrained model write database rows directly would duplicate validation, expose a larger trusted surface and make provenance difficult to audit.

The reader-facing application only needs the current public graph. Research sources and evidence are required to produce reliable data but should not be returned by public endpoints.

## Decision

Content is researched and synthesized as one complete, source-backed `WorkSnapshotInput` by the repository-local `$work-graph-data` Skill.

The Skill must:

- disambiguate the exact work, edition or adaptation and spoiler scope;
- use primary or reputable sources and link evidence to every included character and relationship;
- preserve stable keys and unaffected data when updating;
- store generated JSON only in a bounded temporary directory;
- invoke the deterministic `graph:data` CLI rather than a database client or hand-written mutation request;
- validate before writing and verify the saved public graph afterward.

The CLI and application own deterministic concerns:

- Zod validation, byte/depth limits and canonical content hashing;
- Bearer-key authentication for protected content routes;
- atomic create, complete replacement, retention, version history and deletion;
- ETag preconditions and remote-write/delete safeguards;
- per-work export/import with validation and create-or-ETag-update semantics;
- private-to-public projection into `WorkGraphDTO`;
- spoiler projection and Cytoscape/list rendering;
- deterministic derivation of disposable Cytoscape elements during export.

The application deliberately provides no administrator UI, user authentication flow or partial snapshot editor. Public routes remain read-only.

## Consequences

### Benefits

- Research policy and domain synthesis live in a reviewable Skill rather than UI code.
- Every stored version is complete and reproducible; public rendering never depends on a partial patch.
- Sources and evidence remain available to protected content operations without leaking publicly.
- CLI validation and API transactions provide a deterministic boundary around AI-generated data.
- Per-work exports provide a portable current snapshot without turning renderer data into the content contract.
- Adding a new work requires no change to `/works/[slug].vue`.

### Trade-offs

- Content production requires a running application, PostgreSQL and a configured API key.
- Editors cannot make ad-hoc browser changes; updates must read and replace the complete snapshot.
- External research availability and source quality constrain how much data can be created safely.
- Remote writes require an additional confirmation step.
- Portable snapshots contain private Sources and Evidence Links, so `data/` remains local and Git-ignored.

## Rejected Alternatives

- Direct database writes from an agent: bypasses schema, transaction, concurrency and safety rules.
- A browser admin/editor: introduces authentication, authorization and partial-editing complexity that the current product does not need.
- Storing or accepting Cytoscape elements as content: couples the snapshot contract to one renderer and weakens the domain boundary. `graph:data export` may derive disposable elements through the repository adapter, but they are never authoritative import data.
- Publicly returning sources/evidence: exposes private research material that readers do not need.

## Current Implementation

- Skill: `.agents/skills/work-graph-data/`
- Private contract: `app/features/graph/work-snapshot.schema.ts`
- CLI: `scripts/graph-data/`
- Portable-data adapter: `scripts/graph-data/portable-data.ts`
- Protected API: `server/api/content/works/`
- Version repository: `server/features/content/content.repository.ts`
- Public mapping: `server/features/works/`
- Public page: `app/pages/works/[slug].vue`
