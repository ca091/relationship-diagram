---
name: work-graph-data
description: Use when a relationship-diagram repository task involves researching a work or exact adaptation, producing graph data, or creating, updating, inspecting, versioning, exporting, importing, or deleting a complete work snapshot.
---

# Work Graph Data

## Overview

Produce source-backed domain snapshots and manage their portable per-work representation through the deterministic `graph:data` CLI. The Skill owns research and synthesis; the application owns validation, persistence, public projection, renderer adaptation, and rendering.

Read [snapshot-contract.md](references/snapshot-contract.md) before generating data, [research-policy.md](references/research-policy.md) before browsing, and [completeness-audit.md](references/completeness-audit.md) before claiming a create or update is complete.

## Invocation

A one-sentence request is sufficient when it states the operation and identifies the work or adaptation, for example: `$work-graph-data 创建古龙小说原著《绝代双骄》的完整关系图数据。` Do not require the user to restate this Skill's workflow, schema fields, CLI commands, unit count, or evidence policy. Research details that can be established safely; ask only for identity, scope, spoiler, or write-target choices that remain materially ambiguous.

## Research-backed Create/Update Workflow

1. Identify the exact work or adaptation: medium, year, edition/season, unit type/count, scope, and spoiler boundary. Ask only for identity or scope details that cannot be established safely.
2. Use `RELATIONSHIP_API_BASE_URL` and authenticate only through `RELATIONSHIP_API_KEY`. Never print credentials.
3. Run `pnpm graph:data list`. For an update, fetch the baseline first:
   `pnpm graph:data get --slug <slug> --out <temporary-path>/current.json` and, when useful, `pnpm graph:data versions --slug <slug>`.
4. Create a bounded workspace with `work_graph_tmp_dir="$(mktemp -d)"`. Keep generated JSON only there; never commit it.
5. Browse primary or reputable sources. Record short excerpts and connect character and relationship claims through `evidence`.
6. Build the semantic completeness inputs from `references/completeness-audit.md`. Keep temporary character and relationship candidate ledgers, review every importance-3 pair, make a chronological event pass, and record material exclusions instead of silently dropping candidates. Source co-occurrence discovers candidates but does not prove a relationship.
7. Generate one complete snapshot. On update, preserve existing stable keys and intentional order, merge requested changes, and remove data only when requested. Never send a partial patch. For a targeted correction, re-audit the touched characters, their one-hop neighbours, and the source passages used by the change.
8. Run `scripts/audit-snapshot.mjs` against the generated snapshot and temporary coverage ledger. Resolve ledger mismatches, unreviewed pairs, isolated characters, and suspiciously low-degree core characters before continuing.
9. Validate before any write:
   `pnpm graph:data validate --file <temporary-path>/snapshot.json`.
   Review its slug, counts, evidence counts, and SHA-256. Schema validity is necessary but does not replace the semantic completeness audit.
10. Write only after the target and summary are clear. Include candidate exclusions, unresolved uncertainty, and completeness-audit warnings in the summary:
   - Create: `pnpm graph:data create --file <temporary-path>/snapshot.json`
   - Update: `pnpm graph:data update --slug <slug> --file <temporary-path>/snapshot.json`
   - Remote create/update: show the target and summary, obtain confirmation, then add `--confirm-write`.
11. Re-read with `pnpm graph:data get --slug <slug> --out <temporary-path>/saved.json`. Fetch `/api/works/<slug>/graph`, validate it as `WorkGraphDTO`, and verify the public graph has the expected character and relationship counts without `sources` or `evidence`.
12. Delete the exact temporary directory after success. Preserve and print its path after failure.

## Command Reference

| Intent | Command |
| --- | --- |
| Validate | `pnpm graph:data validate --file <file>` |
| List | `pnpm graph:data list` |
| Read | `pnpm graph:data get --slug <slug> [--version <n>] [--out <file>]` |
| Create | `pnpm graph:data create --file <file>` |
| Update | `pnpm graph:data update --slug <slug> --file <file>` |
| Export current data | `pnpm graph:data export --slug <slug>` |
| Import local data | `pnpm graph:data import --slug <slug> [--confirm-write]` |
| Versions | `pnpm graph:data versions --slug <slug>` |
| Delete | `pnpm graph:data delete --slug <exact-slug> --confirm <exact-slug>` |

Export writes `data/<slug>/snapshot.json` and a derived `data/<slug>/cytoscape.json`. Import treats only `snapshot.json` as authoritative, performs a create-or-ETag-update, and regenerates both files after success. The `data/` directory is local and Git-ignored; never commit its private Sources or Evidence Links.

## Portable Data Workflow

- Export is an explicit read operation: `pnpm graph:data export --slug <slug>` reads the protected Current Snapshot and overwrites both local files for that Work.
- `snapshot.json` is the exact private `WorkSnapshotInput` used for import. It includes Sources and Evidence Links and must remain local unless the user deliberately moves it through another secure channel.
- `cytoscape.json` is disposable output derived from the complete graph in Faction layout mode by the repository adapter. It may be passed directly as Cytoscape `elements`, but must never be edited and imported as domain content.
- Import validates the file and exact slug, creates a missing Work or replaces an existing Current Snapshot with its current ETag, then regenerates both files. A remote import requires the same displayed target, summary, user confirmation, and `--confirm-write` guard as other remote writes.
- A database backup covers the full operational database and retained history. It cannot replace this per-Work, schema-validated transfer workflow; likewise, a Portable Work Export cannot restore database metadata or historical Snapshot Versions.

## Character Lifecycle and Reading Association

Characters may carry inclusive, ordered, non-overlapping `activeRanges: [{ from, to }]` for case/stage exits and later returns. `revealedAt` remains separate. Omission preserves cumulative visibility; full mode retains everyone. Derive boundaries from original text and record supporting character Evidence Links. Do not infer retirement from a chapter without a mention. If a boundary is uncertain, preserve existing valid ranges or omit them for a new character and report the uncertainty.

For chapter directories or original-text packages, use the adjacent [work-reading-data Skill](../work-reading-data/SKILL.md). Its ZIP is independent from the database and portable `data/` exports. Preserve `work.readingEdition` metadata during unrelated snapshot updates. Audit visible character/faction names and relationship labels against their reveal unit to avoid future identities/outcomes.

## Safety Boundaries

- Do not use direct database access, database credentials, or hand-written HTTP writes.
- Do not hand-author Cytoscape elements, IDs, classes, compound nodes, or styles. Generate domain entities only; `graph:data export` is the sole supported adapter for derived Cytoscape elements.
- Do not put secrets in files or logs, snapshots, source URLs, or command output.
- Do not invent facts, URLs, quotations, unit numbers, or evidence links.
- Do not make blind stale retries. After an ambiguous failure, re-read current data; accept matching content as success or rebase deliberately.
- Do not perform unconfirmed deletion. Delete only on an explicit request and only with `--confirm <exact-slug>`.

## Common Mistakes

- Resolve similarly named works/adaptations before research.
- Treat “complete” as a bounded, audited claim. A schema-valid graph can still omit a character or relationship that was never proposed.
- Do not jump directly from a character list to a snapshot. Keep candidate and exclusion ledgers, make a chronological event pass, and inspect graph anomalies first.
- Retain keys when display names change; renaming breaks layouts and continuity.
- Submit the full snapshot; partial JSON is destructive on update.
- Schema validity does not prove rendering; verify the public graph.
