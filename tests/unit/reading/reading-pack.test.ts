// @vitest-environment node
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { readingManifestSchema, matchReadingGraph } from '../../../app/features/reading/reading.schema'
import { createReadingArchive, readReadingArchive } from '../../../server/features/reading/reading-archive'
import { readingManifest, readingTexts, readingWork } from '../../fixtures/reading-work'

describe('reading packages', () => {
  it('roundtrips original paragraphs and distinguishes declared missing text', () => {
    const archive = readReadingArchive(createReadingArchive(readingManifest, readingTexts))
    expect(archive.readChapter('chapter-1')).toBe(readingTexts['chapters/chapter-1.txt'])
    expect(archive.readChapter('chapter-4')).toBeNull()
    expect(() => archive.readChapter('unknown')).toThrow()
  })

  it('requires matching edition identity, unit type, count and stable chapter mappings', () => {
    expect(matchReadingGraph(readingManifest, readingWork.work).compatible).toBe(true)
    for (const work of [
      { ...readingWork.work, readingEdition: undefined },
      { ...readingWork.work, readingEdition: { ...readingWork.work.readingEdition, key: 'other' } },
      { ...readingWork.work, totalUnits: 5 },
      { ...readingWork.work, unitType: 'chapter' as const },
      { ...readingWork.work, readingEdition: { ...readingWork.work.readingEdition, chapterIds: ['changed'] } }
    ]) expect(matchReadingGraph(readingManifest, work).compatible).toBe(false)
  })

  it('rejects duplicate IDs, backwards mapping and paths outside the canonical chapter entry', () => {
    const chapters = readingManifest.chapters
    for (const badChapters of [
      [chapters[0], chapters[0], ...chapters.slice(2)],
      [...chapters].reverse(),
      [{ ...chapters[0], file: '../outside.txt' }, ...chapters.slice(1)]
    ]) expect(readingManifestSchema.safeParse({ ...readingManifest, chapters: badChapters }).success).toBe(false)
  })

  it('does not silently mark a broken declared chapter as missing', () => {
    const bytes = zipSync({ 'manifest.json': strToU8(JSON.stringify(readingManifest)) })
    expect(() => readReadingArchive(bytes).readChapter('chapter-1')).toThrow()
    expect(() => createReadingArchive(readingManifest, {})).toThrow()
  })

  it('rejects invalid ZIP, malformed UTF-8, unsafe entries and oversized inflated files', () => {
    expect(() => readReadingArchive(new Uint8Array([1, 2, 3]))).toThrow()
    const manifest = strToU8(JSON.stringify(readingManifest))
    expect(() => readReadingArchive(zipSync({ 'manifest.json': manifest, '../escape': strToU8('bad') }))).toThrow()
    expect(() => readReadingArchive(zipSync({
      'manifest.json': manifest,
      ...Object.fromEntries(Object.entries(readingTexts).map(([name, text]) => [name, strToU8(text)])),
      'chapters/chapter-1.txt': new Uint8Array([0xff])
    })).readChapter('chapter-1')).toThrow(/encoding|encoded|UTF/i)
    expect(() => readReadingArchive(zipSync({
      'manifest.json': manifest, 'chapters/chapter-1.txt': new Uint8Array(2 * 1024 * 1024 + 1)
    }))).toThrow()
  })
})
