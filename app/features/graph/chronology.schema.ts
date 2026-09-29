import { z } from 'zod'

const chapterIdSchema = z.string().min(1).max(255).regex(/^[a-z0-9]+(?:[-_:][a-z0-9]+)*$/)

export const readingEditionSchema = z.object({
  key: chapterIdSchema,
  title: z.string().trim().min(1).max(300),
  chapterIds: z.array(chapterIdSchema).min(1).max(100_000)
}).superRefine((edition, context) => {
  if (new Set(edition.chapterIds).size !== edition.chapterIds.length) {
    context.addIssue({ code: 'custom', path: ['chapterIds'], message: 'Chapter IDs must be unique' })
  }
})

export const activeRangesSchema = z.array(z.object({
  from: z.number().int().positive(),
  to: z.number().int().positive()
})).min(1).max(1000).superRefine((ranges, context) => {
  ranges.forEach((range, index) => {
    if (range.to < range.from || (index > 0 && range.from <= ranges[index - 1]!.to)) {
      context.addIssue({
        code: 'custom', path: [index],
        message: 'Active ranges must be ordered, non-overlapping and include both endpoints'
      })
    }
  })
})

export function validateChronology(
  work: { totalUnits: number, readingEdition?: z.infer<typeof readingEditionSchema> },
  characters: readonly { activeRanges?: z.infer<typeof activeRangesSchema> }[],
  context: z.RefinementCtx
): void {
  if (work.readingEdition && work.readingEdition.chapterIds.length !== work.totalUnits) {
    context.addIssue({
      code: 'custom', path: ['work', 'readingEdition', 'chapterIds'],
      message: 'Chapter IDs must cover every graph unit in order'
    })
  }
  characters.forEach((character, index) => {
    character.activeRanges?.forEach((range, rangeIndex) => {
      if (range.to > work.totalUnits) {
        context.addIssue({
          code: 'custom', path: ['characters', index, 'activeRanges', rangeIndex, 'to'],
          message: 'Active range must not exceed work.totalUnits'
        })
      }
    })
  })
}
