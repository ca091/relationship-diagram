---
name: work-reading-data
description: Create or update local chapter reading ZIP packages and their graph association in the relationship-diagram repository when the user requests original-text reading data, chapter directories, or combined reading and relationship data.
---

# Work Reading Data

Produce a reading package from a specified original edition, and coordinate its association with graph data. Original text and chapter directory live in a local ZIP on the application host; relationship snapshots remain in PostgreSQL. The browser has no import UI, text cache or saved reading progress.

Read [the package contract](references/reading-package-contract.md) before producing files. For researching or writing graph snapshots, use the adjacent [work-graph-data Skill](../work-graph-data/SKILL.md) and its research/completeness references; keep its `graph:data`, ETag and remote-write safeguards.

## Invocation and scope

A request such as `$work-reading-data 为指定版本的《龙图公案》生成章节阅读包和关系图` is sufficient. Resolve facts from the supplied text and reliable sources. Ask only for materially ambiguous edition, source-text location, scope or write target. Do not treat a work mentioned as an example as a content-production request.

- Combined request: produce original text, directory, graph association and a complete graph snapshot using both Skills.
- Text-only correction: preserve graph data and use its current compatible snapshot; skip graph writes when its association already matches.
- Graph-only work: use `work-graph-data` directly. No new ZIP is necessary for layout or relationship corrections.

## Workflow

1. Establish the exact original edition, unit count and boundaries. Use provided local original text or a verified original-text source. Preserve wording and paragraph boundaries; never rewrite or invent missing original prose. Convert to UTF-8 plain text and mark unavailable chapters explicitly.
2. Create a bounded temporary workspace with `reading_work_tmp_dir="$(mktemp -d)"`. Inspect any existing local ZIP manifest before updating; fetch an existing full graph snapshot through `pnpm graph:data get --slug <slug> --out <tmp>/current.json`. Preserve stable edition/chapter/entity keys, intentional order and unaffected graph content.
3. Prepare `manifest.json` and `chapters/<chapterId>.txt`. Set unique stable chapter IDs and consecutive `graphUnit` values. Set the graph snapshot's `work.readingEdition` to the same edition key and ordered chapter IDs. Reuse the key for text corrections; choose a new edition key when original edition or chapter boundaries change. Full text must never enter graph snapshots, Sources or Evidence excerpts.
4. For combined work, follow `work-graph-data` research and semantic completeness audits. Determine source-backed multi-case character `activeRanges`, including later returns; uncertain retirement boundaries must be reported, not guessed. Check public character/faction names and relationship labels for future identities or outcomes at their first reveal unit.
5. Validate the complete snapshot with `pnpm graph:data validate --file <tmp>/snapshot.json`. Stage and verify the ZIP before writing either deliverable:
   `pnpm reading:data pack --manifest <tmp>/manifest.json --content-dir <tmp> --snapshot <tmp>/snapshot.json --out <tmp>/candidate.zip`
6. When graph changes are requested or necessary for the requested association, create/update via `graph:data` using the existing Skill's target, authorization and ETag rules. Never write the database or HTTP mutations directly. Re-read the saved/current snapshot into `<tmp>/saved.json`.
7. Publish the local package against that saved snapshot:
   `pnpm reading:data pack --manifest <tmp>/manifest.json --content-dir <tmp> --snapshot <tmp>/saved.json`
   Omitting `--out` atomically replaces `READING_DATA_DIR/<slug>.zip` (default `reading-data/`). Use `--out` for a staging/deployment artifact. A remote graph write does not transfer the ZIP: arrange delivery to the intended application host explicitly rather than assuming the agent's machine is the host.
8. Verify the published ZIP with `pnpm reading:data validate --file <reading-directory>/<slug>.zip --snapshot <tmp>/saved.json`. Verify `/api/reading`, `/api/reading/<slug>` and representative chapter responses. Read chapter N uses graph boundary N−1: check first-chapter empty graph, case exit and later reentry at the appropriate boundary.
9. Report edition, chapter counts, missing text, graph linkage, write targets and uncertain lifecycle boundaries. Delete the exact temporary directory after success, preserving the final reading ZIP. On failure retain and print the temporary path.

## Preservation and failure rules

- One active original edition per work is supported. Preserve the existing package for text-only corrections; replace only requested material. Chapter title corrections do not change chapter IDs.
- No browser import, uploads, reading-progress records or generated real-work fixtures belong in this workflow.
- Graph writes and local ZIP replacement are independent operations. Do not claim both succeeded before verifying both. On partial failure report which completed; reread state before retrying.
- A valid package with graph-version/mapping mismatch remains readable but graph linkage is disabled. Schema validity does not prove the selected original edition or chapter mapping is correct.
- Local ZIP is an independent content artifact, not a `data/` portable graph export or database backup. Do not commit ZIPs, original text or generated snapshots, and never include credentials in artifacts or output.
