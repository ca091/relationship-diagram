# WorkSnapshotInput Contract

Use `.agents/skills/work-graph-data/assets/example-snapshot.json` as a structural example and `app/features/graph/work-snapshot.schema.ts` as the executable authority. The CLI normalizes a missing `layouts` value to `{}`.

The current parser accepts at most 1 MiB of JSON and a maximum nesting depth of 20. Schema collection limits are 100 factions, 200 characters, 2,000 relationships, 2,000 sources, and 5,000 evidence links. These limits are validation boundaries, not content targets; include only source-backed entities that serve the selected scope.

## Top-level fields

| Field | Rules |
| --- | --- |
| `schemaVersion` | Must be `1`. |
| `work` | Slug, title, `unitType` (`episode` or `chapter`), positive `totalUnits`; optional original title, description, year, cover URL. |
| `factions` | Stable key, name, optional description, integer display order. Empty is valid. |
| `characters` | Stable key, name, aliases, summary, optional faction/avatar, importance 1–3, introduction and reveal units. |
| `relationships` | Stable key and valid endpoints; type, label, direction, strength 1–3, active/reveal units, optional summary. |
| `sources` | Stable key, HTTP(S) URL without credentials, title, offset-aware retrieval timestamp, optional short excerpt. |
| `evidence` | Links a source key to an existing character or relationship key. |
| `layouts` | Optional `faction`/`free` maps from character key to finite `{x, y}`. Prefer `{}` unless coordinates are known. |

Relationship types are `family`, `romance`, `friend`, `enemy`, `mentor`, `loyalty`, `control`, and `other`. All unit values must be positive and at most `work.totalUnits`; `activeTo` cannot precede `activeFrom`.

## Optional chronology and reading metadata

Characters optionally support `activeRanges: [{ from, to }]`: positive inclusive endpoints, non-empty ordered non-overlapping ranges within `work.totalUnits`. Progress mode requires both revelation and membership in an active range. Omission preserves legacy cumulative visibility. Full mode keeps all characters; hidden endpoints hide relationships.

`work.readingEdition` optionally contains `{ key, title, chapterIds }`. IDs must be unique stable keys, covering every graph unit in order, with count equal to `totalUnits`. The edition key identifies the source text version, not a graph snapshot revision. Chapter titles and full original text belong in the separate reading ZIP. Use [work-reading-data](../../work-reading-data/SKILL.md) when producing that artifact.

## Stable key policy

Keys use lowercase ASCII letters/numbers separated by `-`, `_`, or `:`. Choose semantic keys once:

- character: `elizabeth-bennet`
- faction: `bennet-family`
- relationship: `elizabeth-bennet:romance:fitzwilliam-darcy`
- source: `source-project-gutenberg`

For an update, read the current full snapshot first and retain every existing key for the same entity. A display-name, alias, source-title, or relationship-label change does not justify a new key. For a new undirected relationship, order endpoint keys lexically before constructing its key; existing keys always win over this convention.

## Completeness and privacy

An update replaces the entire stored snapshot. Preserve unaffected entities, sources, evidence, layouts, and meaningful array order. Every included character and relationship should have at least one defensible evidence link. Sources and evidence remain in private content responses and are intentionally omitted from the public `WorkGraphDTO`.

Do not include server-owned IDs, snapshot version, ETag, content hash, timestamps other than `retrievedAt`, or Cytoscape-specific data.

## Portable representation

`pnpm graph:data export --slug <slug>` writes the Current Snapshot to `data/<slug>/snapshot.json` in exactly this contract and derives `data/<slug>/cytoscape.json` through `app/features/graph/cytoscape-elements.ts`.

- `snapshot.json` is the only authoritative import payload. It contains private Sources and Evidence Links but no server-owned version metadata.
- `cytoscape.json` represents the complete graph in Faction layout mode. It is renderer-specific, disposable, and never accepted by `graph:data import` or stored as a Work Snapshot.
- Both files describe only the exported Current Snapshot. They do not contain retained Snapshot Versions and do not constitute a PostgreSQL backup.
- The entire `data/` directory is Git-ignored and created on demand. Do not commit or hand-edit exported files.
