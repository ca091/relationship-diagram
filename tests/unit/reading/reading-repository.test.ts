// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createReadingArchive } from '../../../server/features/reading/reading-archive'
import { createReadingRepository } from '../../../server/features/reading/reading.repository'
import { readingManifest, readingTexts, readingWork } from '../../fixtures/reading-work'

const directories: string[] = []
afterEach(async () => { await Promise.all(directories.splice(0).map(path => rm(path, { recursive: true, force: true }))) })

async function setup() {
  const directory = await mkdtemp(join(tmpdir(), 'reading-test-'))
  directories.push(directory)
  const works = {
    listPublishedWorks: vi.fn(async () => [readingWork.work, { ...readingWork.work, slug: 'no-pack' }]),
    getPublishedGraphBySlug: vi.fn(async () => readingWork)
  }
  const file = join(directory, 'the-signal.zip')
  await writeFile(file, createReadingArchive(readingManifest, readingTexts))
  return { directory, file, works, repository: createReadingRepository(directory, works) }
}

describe('reading repository', () => {
  it('lists the intersection with stored graph works and treats an absent directory as empty', async () => {
    const { repository, directory, works } = await setup()
    expect((await repository.listWorks()).map(work => work.slug)).toEqual(['the-signal'])
    expect(await createReadingRepository(join(directory, 'absent'), works).listWorks()).toEqual([])
  })

  it('reads the ZIP again for every chapter request and returns only the previous boundary', async () => {
    const { repository, file } = await setup()
    const first = await repository.getChapter('the-signal', 'chapter-1')
    expect(first?.graph?.characters).toEqual([])
    const second = await repository.getChapter('the-signal', 'chapter-2')
    expect(second?.graph?.characters.map(character => character.key)).toEqual(['aria'])
    expect(JSON.stringify(second?.graph)).not.toContain('A Warden scout following a strange signal.')
    expect(Object.keys(second?.graph?.layouts.free?.positions ?? {})).toEqual(['aria'])
    await writeFile(file, createReadingArchive(readingManifest, { ...readingTexts, 'chapters/chapter-2.txt': '已修订原文' }))
    expect((await repository.getChapter('the-signal', 'chapter-2'))?.chapter.text).toBe('已修订原文')
    expect((await repository.getChapter('the-signal', 'chapter-4'))?.graph?.characters.map(character => character.key))
      .not.toContain('borin')
  })

  it('preserves readable text on mapping mismatch and handles missing chapter text explicitly', async () => {
    const { repository, works } = await setup()
    works.getPublishedGraphBySlug.mockResolvedValue({ ...readingWork, work: { ...readingWork.work, totalUnits: 5 } })
    const chapter = await repository.getChapter('the-signal', 'chapter-2')
    expect(chapter?.chapter.text).toBe(readingTexts['chapters/chapter-2.txt'])
    expect(chapter?.graph).toBeNull()
    expect(chapter?.link.compatible).toBe(false)
    expect((await repository.getChapter('the-signal', 'chapter-4'))?.chapter.text).toBeNull()
  })

  it('restores a returning character and still-active relationship at the next chapter boundary', async () => {
    const { repository, file, works } = await setup()
    const edition = { ...readingWork.work.readingEdition, chapterIds: [...readingWork.work.readingEdition.chapterIds, 'chapter-5'] }
    works.getPublishedGraphBySlug.mockResolvedValue({ ...readingWork, work: { ...readingWork.work, totalUnits: 5, readingEdition: edition } })
    await writeFile(file, createReadingArchive({
      ...readingManifest, work: { ...readingManifest.work, totalUnits: 5 },
      chapters: [...readingManifest.chapters, { id: 'chapter-5', title: '第五章', graphUnit: 5, file: 'chapters/chapter-5.txt' }]
    }, { ...readingTexts, 'chapters/chapter-5.txt': '人物再次入场后的下一章。' }))
    const response = await repository.getChapter('the-signal', 'chapter-5')
    expect(response?.graph?.characters.map(character => character.key)).toContain('borin')
    expect(response?.graph?.relationships.map(relationship => relationship.key)).toContain('aria:friend:borin')
  })

  it('does not serve orphan packs, unknown chapters or path traversal', async () => {
    const { repository, works } = await setup()
    expect(await repository.getChapter('the-signal', 'unknown')).toBeNull()
    expect(await repository.getDirectory('../the-signal')).toBeNull()
    works.getPublishedGraphBySlug.mockResolvedValue(null as never)
    expect(await repository.getChapter('the-signal', 'chapter-1')).toBeNull()
  })
})
