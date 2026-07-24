---
name: work-graph-data
description: Use when a relationship-diagram repository task involves researching a work or exact adaptation, producing graph data, or creating, updating, inspecting, versioning, or deleting a complete work snapshot.
---

# Work Graph Data

## Overview

Produce source-backed domain snapshots through the deterministic `graph:data` CLI. The Skill owns research and synthesis; the application owns validation, persistence, public projection, and rendering.

Read [snapshot-contract.md](references/snapshot-contract.md) before generating data and [research-policy.md](references/research-policy.md) before browsing.

## Invocation

A one-sentence request is sufficient when it states the operation and identifies the work or adaptation, for example: `$work-graph-data 创建古龙小说原著《绝代双骄》的完整关系图数据。` Do not require the user to restate this Skill's workflow, schema fields, CLI commands, unit count, or evidence policy. Research details that can be established safely; ask only for identity, scope, spoiler, or write-target choices that remain materially ambiguous.

## Workflow

1. Identify the exact work or adaptation: medium, year, edition/season, unit type/count, scope, and spoiler boundary. Ask only for identity or scope details that cannot be established safely.
2. Use `RELATIONSHIP_API_BASE_URL` and authenticate only through `RELATIONSHIP_API_KEY`. Never print credentials.
3. Run `pnpm graph:data list`. For an update, fetch the baseline first:
   `pnpm graph:data get --slug <slug> --out <temporary-path>/current.json` and, when useful, `pnpm graph:data versions --slug <slug>`.
4. Create a bounded workspace with `work_graph_tmp_dir="$(mktemp -d)"`. Keep generated JSON only there; never commit it.
5. Browse primary or reputable sources. Record short excerpts and connect character and relationship claims through `evidence`.
6. Generate one complete snapshot. On update, preserve existing stable keys and intentional order, merge requested changes, and remove data only when requested. Never send a partial patch.
7. Validate before any write:
   `pnpm graph:data validate --file <temporary-path>/snapshot.json`.
   Review its slug, counts, evidence counts, and SHA-256.
8. Write only after the target and summary are clear:
   - Create: `pnpm graph:data create --file <temporary-path>/snapshot.json`
   - Update: `pnpm graph:data update --slug <slug> --file <temporary-path>/snapshot.json`
   - Remote create/update: show the target and summary, obtain confirmation, then add `--confirm-write`.
9. Re-read with `pnpm graph:data get --slug <slug> --out <temporary-path>/saved.json`. Fetch `/api/works/<slug>/graph`, validate it as `WorkGraphDTO`, and verify the public graph has the expected character and relationship counts without `sources` or `evidence`.
10. Delete the exact temporary directory after success. Preserve and print its path after failure.

## Command Reference

| Intent | Command |
| --- | --- |
| Validate | `pnpm graph:data validate --file <file>` |
| List | `pnpm graph:data list` |
| Read | `pnpm graph:data get --slug <slug> [--version <n>] [--out <file>]` |
| Create | `pnpm graph:data create --file <file>` |
| Update | `pnpm graph:data update --slug <slug> --file <file>` |
| Versions | `pnpm graph:data versions --slug <slug>` |
| Delete | `pnpm graph:data delete --slug <exact-slug> --confirm <exact-slug>` |

## Safety Boundaries

- Do not use direct database access, database credentials, or hand-written HTTP writes.
- Do not generate Cytoscape elements, IDs, classes, compound nodes, or styles; generate domain entities only.
- Do not put secrets in files or logs, snapshots, source URLs, or command output.
- Do not invent facts, URLs, quotations, unit numbers, or evidence links.
- Do not make blind stale retries. After an ambiguous failure, re-read current data; accept matching content as success or rebase deliberately.
- Do not perform unconfirmed deletion. Delete only on an explicit request and only with `--confirm <exact-slug>`.

## Common Mistakes

- Resolve similarly named works/adaptations before research.
- Retain keys when display names change; renaming breaks layouts and continuity.
- Submit the full snapshot; partial JSON is destructive on update.
- Schema validity does not prove rendering; verify the public graph.
