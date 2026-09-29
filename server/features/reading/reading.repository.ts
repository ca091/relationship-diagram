import { open } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createError } from 'h3'

import { projectGraph } from '../../../app/features/graph/projection'
import { workGraphSchema, type WorkGraphDTO } from '../../../app/features/graph/graph.schema'
import { workSlugSchema } from '../../../app/features/graph/work-snapshot.schema'
import { matchReadingGraph, readingChapterResponseSchema, readingDirectorySchema } from '../../../app/features/reading/reading.schema'
import * as publishedWorks from '../works/public-work.repository'
import { MAX_READING_ARCHIVE_BYTES, readReadingArchive } from './reading-archive'

interface ReadingWorks {
  listPublishedWorks: () => Promise<readonly { slug: string, title: string }[]>
  getPublishedGraphBySlug: (slug: string) => Promise<WorkGraphDTO | null>
}

export function readingDataDirectory(): string {
  return resolve(process.env.READING_DATA_DIR || 'reading-data')
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

function safeReadingGraph(graph: WorkGraphDTO, boundary: number): WorkGraphDTO {
  const projected = projectGraph(graph, { mode: 'progress', unit: boundary })
  const keys = new Set(projected.characters.map(character => character.key))
  const factionKeys = new Set(projected.characters.flatMap(character => character.factionKey ? [character.factionKey] : []))
  return workGraphSchema.parse({
    ...projected,
    factions: projected.factions.filter(faction => factionKeys.has(faction.key))
      .map(faction => ({ key: faction.key, name: faction.name, order: faction.order })),
    characters: projected.characters.map(character => ({
      key: character.key, name: character.name, aliases: [], summary: '仅展示当前已公开关系。',
      factionKey: character.factionKey, importance: character.importance,
      introducedAt: character.introducedAt, revealedAt: character.revealedAt
    })),
    relationships: projected.relationships.map(({ summary: _summary, activeTo, ...relationship }) => ({
      ...relationship, ...(activeTo !== undefined && activeTo <= boundary ? { activeTo } : {})
    })),
    layouts: Object.fromEntries(Object.entries(projected.layouts).map(([mode, layout]) => [mode, {
      positions: Object.fromEntries(Object.entries(layout?.positions ?? {}).filter(([key]) => keys.has(key)))
    }]))
  })
}

export function createReadingRepository(directory: string, works: ReadingWorks = publishedWorks) {
  async function readPack(slug: string) {
    if (!workSlugSchema.safeParse(slug).success) return null
    let handle
    try {
      handle = await open(resolve(directory, `${slug}.zip`), 'r')
      const stat = await handle.stat()
      if (!stat.isFile() || stat.size > MAX_READING_ARCHIVE_BYTES) throw new Error('Invalid reading ZIP size')
      const archive = readReadingArchive(await handle.readFile())
      if (archive.manifest.work.slug !== slug) throw new Error('Reading ZIP belongs to another work')
      return archive
    } catch (error) {
      if (isMissing(error)) return null
      throw createError({ statusCode: 422, statusMessage: 'Reading pack is invalid' })
    } finally {
      await handle?.close()
    }
  }

  async function listWorks() {
    const result = []
    for (const work of await works.listPublishedWorks()) {
      try {
        const archive = await readPack(work.slug)
        if (archive) result.push({
          slug: work.slug, title: work.title, editionTitle: archive.manifest.edition.title,
          chapterCount: archive.manifest.chapters.length
        })
      } catch {
        // Invalid local packages are unavailable; direct access explains the error.
      }
    }
    return result
  }

  async function load(slug: string) {
    const archive = await readPack(slug)
    if (!archive) return null
    const graph = await works.getPublishedGraphBySlug(slug)
    if (!graph) return null
    return { archive, graph, link: matchReadingGraph(archive.manifest, graph.work) }
  }

  async function getDirectory(slug: string) {
    const loaded = await load(slug)
    return loaded ? readingDirectorySchema.parse({ schemaVersion: 1, manifest: loaded.archive.manifest, link: loaded.link }) : null
  }

  async function getChapter(slug: string, id: string) {
    const loaded = await load(slug)
    if (!loaded) return null
    const chapter = loaded.archive.manifest.chapters.find(item => item.id === id)
    if (!chapter) return null
    let text
    try { text = loaded.archive.readChapter(id) } catch {
      throw createError({ statusCode: 422, statusMessage: 'Chapter text is invalid' })
    }
    return readingChapterResponseSchema.parse({
      schemaVersion: 1, manifest: loaded.archive.manifest, link: loaded.link,
      chapter: { ...chapter, text },
      graph: loaded.link.compatible ? safeReadingGraph(loaded.graph, chapter.graphUnit - 1) : null
    })
  }

  return { listWorks, getDirectory, getChapter }
}

export function readingRepository() {
  return createReadingRepository(readingDataDirectory())
}
