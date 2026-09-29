import { strToU8, unzipSync, zipSync } from 'fflate'

import { readingManifestSchema, type ReadingManifest } from '../../../app/features/reading/reading.schema'

export const MAX_READING_ARCHIVE_BYTES = 64 * 1024 * 1024
const MAX_CHAPTER_BYTES = 2 * 1024 * 1024
const MAX_MANIFEST_BYTES = 16 * 1024 * 1024
const MAX_TOTAL_BYTES = 256 * 1024 * 1024

function decode(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

/** No extraction to disk or retained cache. Only the requested member is inflated. */
export function readReadingArchive(bytes: Uint8Array) {
  if (bytes.byteLength > MAX_READING_ARCHIVE_BYTES) throw new Error('Reading ZIP exceeds 64 MiB')
  const entries = new Set<string>()
  let totalBytes = 0
  const manifestFiles = unzipSync(bytes, {
    filter(entry) {
      if (entries.has(entry.name) || !/^(manifest\.json|chapters\/[a-z0-9]+(?:[-_:][a-z0-9]+)*\.txt)$/.test(entry.name)) {
        throw new Error('Reading ZIP contains a duplicate or unsafe entry')
      }
      entries.add(entry.name)
      totalBytes += entry.originalSize
      const maximum = entry.name === 'manifest.json' ? MAX_MANIFEST_BYTES : MAX_CHAPTER_BYTES
      if (entry.originalSize > maximum || totalBytes > MAX_TOTAL_BYTES || entries.size > 100_001) {
        throw new Error('Reading ZIP inflated size exceeds its limit')
      }
      return entry.name === 'manifest.json'
    }
  })
  const manifestBytes = manifestFiles['manifest.json']
  if (!manifestBytes) throw new Error('Reading ZIP needs manifest.json')
  const manifest = readingManifestSchema.parse(JSON.parse(decode(manifestBytes)))
  const declared = new Set(manifest.chapters.flatMap(chapter => chapter.file ? [chapter.file] : []))
  if ([...entries].some(name => name !== 'manifest.json' && !declared.has(name))) {
    throw new Error('Reading ZIP contains an undeclared chapter')
  }
  if ([...declared].some(name => !entries.has(name))) throw new Error('Reading ZIP is missing a declared chapter')

  function readChapter(id: string): string | null {
    const chapter = manifest.chapters.find(item => item.id === id)
    if (!chapter) throw new Error('Unknown chapter')
    if (!chapter.file) return null
    const files = unzipSync(bytes, { filter: entry => entry.name === chapter.file })
    const text = files[chapter.file]
    if (!text) throw new Error('Reading ZIP is missing a declared chapter')
    if (text.byteLength > MAX_CHAPTER_BYTES) throw new Error('Chapter exceeds 2 MiB')
    return decode(text)
  }

  function validateText(): void {
    const files = unzipSync(bytes, { filter: entry => declared.has(entry.name) })
    for (const name of declared) {
      const text = files[name]
      if (!text || text.byteLength > MAX_CHAPTER_BYTES) throw new Error('Chapter text is invalid')
      decode(text)
    }
  }

  return { manifest, readChapter, validateText }
}

export function createReadingArchive(input: unknown, texts: Record<string, string>): Uint8Array {
  const manifest: ReadingManifest = readingManifestSchema.parse(input)
  const files: Record<string, Uint8Array> = { 'manifest.json': strToU8(JSON.stringify(manifest, null, 2)) }
  for (const chapter of manifest.chapters) {
    if (!chapter.file) continue
    const text = texts[chapter.file]
    if (text === undefined) throw new Error(`Missing original text for ${chapter.id}`)
    files[chapter.file] = strToU8(text)
  }
  const bytes = zipSync(files, { level: 6, mtime: new Date('2020-01-01T00:00:00Z') })
  const archive = readReadingArchive(bytes)
  archive.validateText()
  return bytes
}
