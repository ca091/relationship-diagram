import { z } from 'zod'

import { workGraphSchema, type WorkGraphDTO } from '../graph/graph.schema'
import { stableKeySchema, workSlugSchema } from '../graph/work-snapshot.schema'

export const readingChapterSchema = z.object({
  id: stableKeySchema,
  title: z.string().trim().min(1).max(300),
  graphUnit: z.number().int().positive(),
  file: z.string().optional()
}).superRefine((chapter, context) => {
  if (chapter.file !== undefined && chapter.file !== `chapters/${chapter.id}.txt`) {
    context.addIssue({ code: 'custom', path: ['file'], message: 'Chapter file must be chapters/<id>.txt' })
  }
})

export const readingManifestSchema = z.object({
  schemaVersion: z.literal(1),
  work: z.object({
    slug: workSlugSchema,
    title: z.string().trim().min(1).max(300),
    unitType: z.enum(['episode', 'chapter']),
    totalUnits: z.number().int().positive().max(100_000)
  }),
  edition: z.object({ key: stableKeySchema, title: z.string().trim().min(1).max(300) }),
  chapters: z.array(readingChapterSchema).min(1).max(100_000)
}).superRefine((manifest, context) => {
  const ids = new Set<string>()
  manifest.chapters.forEach((chapter, index) => {
    if (ids.has(chapter.id) || chapter.graphUnit !== index + 1) {
      context.addIssue({ code: 'custom', path: ['chapters', index], message: 'Chapters need unique IDs and consecutive graph units in order' })
    }
    ids.add(chapter.id)
  })
  if (manifest.chapters.length !== manifest.work.totalUnits) {
    context.addIssue({ code: 'custom', path: ['chapters'], message: 'Directory must include every chapter, even when text is missing' })
  }
})

export const readingLinkSchema = z.object({ compatible: z.boolean(), reason: z.string().nullable() })

export const readingDirectorySchema = z.object({
  schemaVersion: z.literal(1),
  manifest: readingManifestSchema,
  link: readingLinkSchema
})

export const readingChapterResponseSchema = readingDirectorySchema.extend({
  chapter: readingChapterSchema.extend({ text: z.string().nullable() }),
  graph: workGraphSchema.nullable()
}).superRefine((response, context) => {
  const chapter = response.manifest.chapters.find(item => item.id === response.chapter.id)
  if (!chapter || chapter.graphUnit !== response.chapter.graphUnit || chapter.title !== response.chapter.title) {
    context.addIssue({ code: 'custom', path: ['chapter'], message: 'Chapter does not match its directory' })
  }
  if (response.link.compatible !== (response.graph !== null)) {
    context.addIssue({ code: 'custom', path: ['graph'], message: 'Graph availability must match the reading link' })
  }
  if (response.graph && response.graph.work.slug !== response.manifest.work.slug) {
    context.addIssue({ code: 'custom', path: ['graph'], message: 'Graph belongs to another work' })
  }
})

export const readingCatalogueSchema = z.object({
  schemaVersion: z.literal(1),
  works: z.array(z.object({
    slug: workSlugSchema, title: z.string().min(1),
    editionTitle: z.string().min(1), chapterCount: z.number().int().positive()
  }))
})

export type ReadingManifest = z.infer<typeof readingManifestSchema>
export type ReadingDirectory = z.infer<typeof readingDirectorySchema>
export type ReadingChapterResponse = z.infer<typeof readingChapterResponseSchema>

export function matchReadingGraph(manifest: ReadingManifest, work: WorkGraphDTO['work']): z.infer<typeof readingLinkSchema> {
  if (manifest.work.slug !== work.slug || manifest.work.unitType !== work.unitType
    || manifest.work.totalUnits !== work.totalUnits
    || manifest.edition.key !== work.readingEdition?.key
    || manifest.chapters.some(chapter => work.readingEdition?.chapterIds[chapter.graphUnit - 1] !== chapter.id)) {
    return { compatible: false, reason: '正文版本或章节映射与关系图不一致，暂时无法联动。' }
  }
  return { compatible: true, reason: null }
}
