// @vitest-environment node
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'

import { runReadingData } from '../../../scripts/reading-data/commands'
import { readReadingArchive } from '../../../server/features/reading/reading-archive'
import { readingManifest, readingSnapshot, readingTexts } from '../../fixtures/reading-work'

const directories: string[] = []
afterEach(async () => { await Promise.all(directories.splice(0).map(path => rm(path, { recursive: true, force: true }))) })

describe('reading:data', () => {
  it('packs original local text, verifies graph association and refuses an incompatible replacement', async () => {
    const path = await mkdtemp(join(tmpdir(), 'reading-cli-'))
    directories.push(path)
    await mkdir(join(path, 'chapters'))
    for (const [file, text] of Object.entries(readingTexts)) await writeFile(join(path, file), text)
    const manifest = join(path, 'manifest.json')
    const snapshot = join(path, 'snapshot.json')
    const output = join(path, 'reading.zip')
    await writeFile(manifest, JSON.stringify(readingManifest))
    await writeFile(snapshot, JSON.stringify(readingSnapshot))
    const args = ['pack', '--manifest', manifest, '--content-dir', path, '--snapshot', snapshot, '--out', output]
    await runReadingData(args, () => {})
    const original = await readFile(output)
    expect(readReadingArchive(original).readChapter('chapter-1')).toBe(readingTexts['chapters/chapter-1.txt'])
    await runReadingData(['validate', '--file', output, '--snapshot', snapshot], () => {})
    await writeFile(snapshot, JSON.stringify({ ...readingSnapshot, work: { ...readingSnapshot.work, totalUnits: 5, readingEdition: undefined } }))
    await expect(runReadingData(args, () => {})).rejects.toThrow()
    expect(await readFile(output)).toEqual(original)
  })
})
