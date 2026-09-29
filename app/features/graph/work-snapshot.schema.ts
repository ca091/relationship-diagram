import { z } from 'zod'

import { layoutPositionsSchema, relationshipTypeSchema } from './graph.schema'
import { activeRangesSchema, readingEditionSchema, validateChronology } from './chronology.schema'

export const WORK_SNAPSHOT_MAX_BYTES = 1024 * 1024
export const WORK_SNAPSHOT_MAX_DEPTH = 20

export const stableKeySchema = z.string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[a-z0-9]+(?:[-_:][a-z0-9]+)*$/)

const plainText = (maximum: number) => z.string()
  .trim()
  .min(1)
  .max(maximum)
  .refine(value => !/[<>]/.test(value), 'HTML-like text is not allowed')

const safeHttpUrl = z.string()
  .trim()
  .url()
  .max(2000)
  .superRefine((value, context) => {
    const parsed = new URL(value)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      context.addIssue({ code: 'custom', message: 'Only HTTP(S) URLs are allowed' })
    }
    if (parsed.username || parsed.password) {
      context.addIssue({ code: 'custom', message: 'URL credentials are not allowed' })
    }
  })

export const workSlugSchema = z.string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

const workSchema = z.object({
  slug: workSlugSchema,
  title: plainText(300),
  originalTitle: plainText(300).optional(),
  description: plainText(4000).optional(),
  year: z.number().int().min(1).max(9999).optional(),
  coverUrl: safeHttpUrl.optional(),
  unitType: z.enum(['episode', 'chapter']),
  totalUnits: z.number().int().positive().max(100_000),
  readingEdition: readingEditionSchema.optional()
})

const factionSchema = z.object({
  key: stableKeySchema,
  name: plainText(300),
  description: plainText(2000).optional(),
  order: z.number().int()
})

const characterSchema = z.object({
  key: stableKeySchema,
  name: plainText(300),
  aliases: z.array(plainText(300)).max(50),
  summary: plainText(4000),
  avatarUrl: safeHttpUrl.optional(),
  factionKey: stableKeySchema.optional(),
  importance: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  introducedAt: z.number().int().positive(),
  revealedAt: z.number().int().positive(),
  activeRanges: activeRangesSchema.optional()
})

const relationshipSchema = z.object({
  key: stableKeySchema,
  sourceKey: stableKeySchema,
  targetKey: stableKeySchema,
  type: relationshipTypeSchema,
  label: plainText(300),
  directed: z.boolean(),
  strength: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  activeFrom: z.number().int().positive(),
  activeTo: z.number().int().positive().optional(),
  revealedAt: z.number().int().positive(),
  summary: plainText(4000).optional()
})

const sourceSchema = z.object({
  key: stableKeySchema,
  url: safeHttpUrl,
  title: plainText(500),
  retrievedAt: z.string().datetime({ offset: true }),
  excerpt: plainText(1000).optional()
})

const evidenceSchema = z.object({
  targetKind: z.enum(['character', 'relationship']),
  targetKey: stableKeySchema,
  sourceKey: stableKeySchema
})

const workSnapshotBaseSchema = z.object({
  schemaVersion: z.literal(1),
  work: workSchema,
  factions: z.array(factionSchema).max(100),
  characters: z.array(characterSchema).max(200),
  relationships: z.array(relationshipSchema).max(2000),
  sources: z.array(sourceSchema).max(2000),
  evidence: z.array(evidenceSchema).max(5000),
  layouts: z.object({
    faction: z.object({ positions: layoutPositionsSchema }).optional(),
    free: z.object({ positions: layoutPositionsSchema }).optional()
  }).optional()
})

function addIssue(
  context: z.RefinementCtx,
  path: PropertyKey[],
  message: string
): void {
  context.addIssue({ code: 'custom', path, message })
}

function collectUniqueKeys(
  context: z.RefinementCtx,
  collection: string,
  items: readonly { key: string }[]
): Set<string> {
  const keys = new Set<string>()
  items.forEach((item, index) => {
    if (keys.has(item.key)) addIssue(context, [collection, index, 'key'], `Duplicate key: ${item.key}`)
    keys.add(item.key)
  })
  return keys
}

export const workSnapshotInputSchema = workSnapshotBaseSchema
  .superRefine((snapshot, context) => {
    validateChronology(snapshot.work, snapshot.characters, context)
    const factionKeys = collectUniqueKeys(context, 'factions', snapshot.factions)
    const characterKeys = collectUniqueKeys(context, 'characters', snapshot.characters)
    const relationshipKeys = collectUniqueKeys(context, 'relationships', snapshot.relationships)
    const sourceKeys = collectUniqueKeys(context, 'sources', snapshot.sources)
    const totalUnits = snapshot.work.totalUnits

    snapshot.characters.forEach((character, index) => {
      if (character.factionKey && !factionKeys.has(character.factionKey)) {
        addIssue(context, ['characters', index, 'factionKey'], `Unknown faction key: ${character.factionKey}`)
      }
      for (const field of ['introducedAt', 'revealedAt'] as const) {
        if (character[field] > totalUnits) {
          addIssue(context, ['characters', index, field], `Must not exceed work.totalUnits (${totalUnits})`)
        }
      }
    })

    snapshot.relationships.forEach((relationship, index) => {
      for (const field of ['sourceKey', 'targetKey'] as const) {
        if (!characterKeys.has(relationship[field])) {
          addIssue(context, ['relationships', index, field], `Unknown character key: ${relationship[field]}`)
        }
      }
      if (relationship.activeTo !== undefined && relationship.activeTo < relationship.activeFrom) {
        addIssue(context, ['relationships', index, 'activeTo'], 'activeTo must be at least activeFrom')
      }
      for (const field of ['activeFrom', 'activeTo', 'revealedAt'] as const) {
        const value = relationship[field]
        if (value !== undefined && value > totalUnits) {
          addIssue(context, ['relationships', index, field], `Must not exceed work.totalUnits (${totalUnits})`)
        }
      }
    })

    const evidenceKeys = new Set<string>()
    snapshot.evidence.forEach((evidence, index) => {
      const targetKeys = evidence.targetKind === 'character' ? characterKeys : relationshipKeys
      if (!targetKeys.has(evidence.targetKey)) {
        addIssue(context, ['evidence', index, 'targetKey'], `Unknown ${evidence.targetKind} key: ${evidence.targetKey}`)
      }
      if (!sourceKeys.has(evidence.sourceKey)) {
        addIssue(context, ['evidence', index, 'sourceKey'], `Unknown source key: ${evidence.sourceKey}`)
      }
      const key = `${evidence.targetKind}:${evidence.targetKey}:${evidence.sourceKey}`
      if (evidenceKeys.has(key)) addIssue(context, ['evidence', index], `Duplicate evidence link: ${key}`)
      evidenceKeys.add(key)
    })

    for (const mode of ['faction', 'free'] as const) {
      const positions = snapshot.layouts?.[mode]?.positions ?? {}
      Object.keys(positions).forEach((key) => {
        if (!characterKeys.has(key)) {
          addIssue(context, ['layouts', mode, 'positions', key], `Unknown character key: ${key}`)
        }
      })
    }
  })
  .transform(snapshot => ({ ...snapshot, layouts: snapshot.layouts ?? {} }))

export type WorkSnapshotInput = z.output<typeof workSnapshotInputSchema>
export type WorkSource = WorkSnapshotInput['sources'][number]
export type WorkEvidence = WorkSnapshotInput['evidence'][number]

function assertJsonDepth(value: unknown, depth = 0): void {
  if (depth > WORK_SNAPSHOT_MAX_DEPTH) {
    throw new Error(`Work snapshot JSON must not exceed depth ${WORK_SNAPSHOT_MAX_DEPTH}`)
  }
  if (!value || typeof value !== 'object') return
  for (const child of Object.values(value)) assertJsonDepth(child, depth + 1)
}

export function parseWorkSnapshotJson(rawJson: string): WorkSnapshotInput {
  if (new TextEncoder().encode(rawJson).byteLength > WORK_SNAPSHOT_MAX_BYTES) {
    throw new Error('Work snapshot JSON must not exceed 1 MiB')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch (error) {
    throw new Error('Work snapshot JSON is invalid', { cause: error })
  }

  assertJsonDepth(parsed)
  return workSnapshotInputSchema.parse(parsed)
}
