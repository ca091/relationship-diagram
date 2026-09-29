# Reading Package V1

## Location and validation

The application host reads `READING_DATA_DIR/<slug>.zip` (default `reading-data/`). This directory is Git-ignored, independently stored from graph snapshots. Atomic replacements become visible on the next chapter request. Deleting a database work hides its package from the list without deleting the ZIP.

Executable authorities:
- `app/features/reading/reading.schema.ts`: manifest and response contracts.
- `app/features/graph/chronology.schema.ts`: graph edition and lifecycle contracts.
- `server/features/reading/reading-archive.ts`: allowed members and byte limits.
- `scripts/reading-data/commands.ts`: deterministic packaging and validation.

## Manifest and text

```json
{
  "schemaVersion": 1,
  "work": { "slug": "sample-work", "title": "测试作品", "unitType": "chapter", "totalUnits": 3 },
  "edition": { "key": "original-three-chapter-edition", "title": "原著三章本" },
  "chapters": [
    { "id": "chapter-001", "title": "第一章", "graphUnit": 1, "file": "chapters/chapter-001.txt" },
    { "id": "chapter-002", "title": "第二章", "graphUnit": 2, "file": "chapters/chapter-002.txt" },
    { "id": "chapter-003", "title": "第三章", "graphUnit": 3 }
  ]
}
```

Include every graph unit once, in order, even when its text is unavailable. Stable IDs use lowercase ASCII letters/numbers separated by `-`, `_` or `:`. File names must be exactly `chapters/<id>.txt`. Omit `file` for unavailable original text: its public text is `null`. A declared missing file makes the package invalid. Preserve original paragraphs in UTF-8 plain text; do not generate HTML.

ZIP limit: 64 MiB compressed, 256 MiB total inflated; manifest limit: 16 MiB; chapter limit: 2 MiB; up to 100,000 chapters, additionally constrained by the graph snapshot's 1 MiB limit. Only `manifest.json` and declared chapter files are allowed. Duplicate/unsafe entries, malformed UTF-8 and broken mappings fail validation.

## Graph association and retirement

The complete graph snapshot carries this optional work metadata:

```json
"readingEdition": {
  "key": "original-three-chapter-edition",
  "title": "原著三章本",
  "chapterIds": ["chapter-001", "chapter-002", "chapter-003"]
}
```

Association compares slug, unit type/count, edition key and chapter ID at every graph unit. Chapter IDs must cover all graph units. Edition identity is independent of graph snapshot revision: changing a layout or relationship does not require repacking text. Mismatch disables graph linkage while keeping text readable. Malformed packages are not listed; direct access reports invalid data.

Characters optionally carry `activeRanges: [{ from: 1, to: 3 }, { from: 7, to: 9 }]`. Endpoints are inclusive; ranges must be ordered, non-empty, non-overlapping and within the work. Omit ranges for cumulative visibility. `revealedAt` remains a separate reveal boundary; full mode keeps every character. Exit hides incident edges; reentry still respects each relationship's active/reveal units. Evidence must establish case/stage exits and later returns, not merely a chapter with no mention.

## Commands and checks

```sh
pnpm reading:data pack --manifest <tmp>/manifest.json --content-dir <tmp> --snapshot <tmp>/snapshot.json --out <tmp>/candidate.zip
pnpm reading:data validate --file <tmp>/candidate.zip --snapshot <tmp>/snapshot.json
```

`pack` requires a compatible complete snapshot and performs no database mutation. Without `--out` it uses `READING_DATA_DIR` from process environment or `.env`, then the default `reading-data/`. `validate --file` alone validates the package; adding `--snapshot` checks association. Always validate graph metadata and original-text boundaries before graph writes, then package against the reread saved snapshot.

Public read-only endpoints:
- `/api/reading`: intersection of valid packages with published works.
- `/api/reading/<slug>`: directory and linkage status.
- `/api/reading/<slug>/chapters/<chapterId>`: text and previous-unit projected graph.

Every response is `no-store`. Reading graph data strips full summaries, aliases, source/evidence records, future active ranges and hidden-character layouts. Drawers show only current names and visible relationship labels. These labels still require a source-based spoiler audit.
