import { z } from 'zod'

import { layoutPositionsSchema, relationshipTypeSchema } from '../../../app/features/graph/graph.schema'
import {
  contentVersionSchema,
  contentOriginSchema,
  reviewStatusSchema,
  stableKeySchema,
  workCreateSchema
} from '../revisions/revision.schema'

export const IMPORT_MAX_BYTES = 1024 * 1024
export const IMPORT_MAX_DEPTH = 20

export const importPreviewBodySchema = z.object({
  rawJson: z.string().min(1)
})

export const importCommitBodySchema = importPreviewBodySchema.extend({
  contentVersion: contentVersionSchema,
  previewHash: z.string().regex(/^[a-f0-9]{64}$/)
})

const plainText = (maximum: number) => z.string()
  .trim()
  .min(1)
  .max(maximum)
  .refine(value => !/[<>]/.test(value), 'HTML-like text is not allowed')

const provenanceFields = {
  origin: contentOriginSchema.default('manual'),
  reviewStatus: reviewStatusSchema.default('confirmed')
}

const factionSchema = z.object({
  key: stableKeySchema,
  name: plainText(300),
  description: plainText(2000).optional(),
  order: z.number().int(),
  ...provenanceFields
})

const characterSchema = z.object({
  key: stableKeySchema,
  name: plainText(300),
  aliases: z.array(plainText(300)).max(50),
  summary: plainText(4000),
  avatarUrl: z.string().trim().url().max(2000).optional(),
  factionKey: stableKeySchema.optional(),
  importance: z.number().int().min(1).max(3),
  introducedAt: z.number().int().positive(),
  revealedAt: z.number().int().positive(),
  order: z.number().int(),
  ...provenanceFields
})

const relationshipSchema = z.object({
  key: stableKeySchema,
  sourceKey: stableKeySchema,
  targetKey: stableKeySchema,
  type: relationshipTypeSchema,
  label: plainText(300),
  directed: z.boolean(),
  strength: z.number().int().min(1).max(3),
  activeFrom: z.number().int().positive(),
  activeTo: z.number().int().positive().optional(),
  revealedAt: z.number().int().positive(),
  summary: plainText(4000).optional(),
  order: z.number().int(),
  ...provenanceFields
})

const sourceSchema = z.object({
  key: stableKeySchema,
  url: z.string().trim().url().max(2000),
  title: plainText(500),
  retrievedAt: z.coerce.date().optional(),
  excerpt: plainText(1000).optional()
})

const evidenceSchema = z.object({
  targetKind: z.enum(['character', 'relationship']),
  targetKey: stableKeySchema,
  sourceKey: stableKeySchema
})

const workImportSchema = workCreateSchema.extend({
  title: plainText(300),
  originalTitle: plainText(300).optional(),
  description: plainText(4000).optional()
})

const importSnapshotBaseSchema = z.object({
  schemaVersion: z.literal(1),
  work: workImportSchema,
  factions: z.array(factionSchema).max(100),
  characters: z.array(characterSchema).max(200),
  relationships: z.array(relationshipSchema).max(2000),
  sources: z.array(sourceSchema).max(2000),
  evidence: z.array(evidenceSchema).max(5000),
  layouts: z.object({
    faction: z.object({ positions: layoutPositionsSchema }),
    free: z.object({ positions: layoutPositionsSchema })
  })
})

function addIssue(context: z.RefinementCtx, path: PropertyKey[], message: string) {
  context.addIssue({ code: 'custom', path, message })
}

function checkUniqueKeys(
  context: z.RefinementCtx,
  collection: string,
  items: readonly { key: string }[]
) {
  const seen = new Set<string>()
  items.forEach((item, index) => {
    if (seen.has(item.key)) addIssue(context, [collection, index, 'key'], `Duplicate key: ${item.key}`)
    seen.add(item.key)
  })
}

export const importSnapshotSchema = importSnapshotBaseSchema.superRefine((snapshot, context) => {
  checkUniqueKeys(context, 'factions', snapshot.factions)
  checkUniqueKeys(context, 'characters', snapshot.characters)
  checkUniqueKeys(context, 'relationships', snapshot.relationships)
  checkUniqueKeys(context, 'sources', snapshot.sources)

  const factionKeys = new Set(snapshot.factions.map(item => item.key))
  const characterKeys = new Set(snapshot.characters.map(item => item.key))
  const relationshipKeys = new Set(snapshot.relationships.map(item => item.key))
  const sourceKeys = new Set(snapshot.sources.map(item => item.key))

  snapshot.characters.forEach((character, index) => {
    if (character.factionKey && !factionKeys.has(character.factionKey)) {
      addIssue(context, ['characters', index, 'factionKey'], `Unknown faction key: ${character.factionKey}`)
    }
    for (const field of ['introducedAt', 'revealedAt'] as const) {
      if (character[field] > snapshot.work.totalUnits) {
        addIssue(context, ['characters', index, field], 'Value exceeds work.totalUnits')
      }
    }
  })

  snapshot.relationships.forEach((relationship, index) => {
    if (!characterKeys.has(relationship.sourceKey)) {
      addIssue(context, ['relationships', index, 'sourceKey'], `Unknown character key: ${relationship.sourceKey}`)
    }
    if (!characterKeys.has(relationship.targetKey)) {
      addIssue(context, ['relationships', index, 'targetKey'], `Unknown character key: ${relationship.targetKey}`)
    }
    if (relationship.activeTo !== undefined && relationship.activeTo < relationship.activeFrom) {
      addIssue(context, ['relationships', index, 'activeTo'], 'activeTo must be at least activeFrom')
    }
    for (const field of ['activeFrom', 'activeTo', 'revealedAt'] as const) {
      const value = relationship[field]
      if (value !== undefined && value > snapshot.work.totalUnits) {
        addIssue(context, ['relationships', index, field], 'Value exceeds work.totalUnits')
      }
    }
  })

  const evidenceKeys = new Set<string>()
  snapshot.evidence.forEach((evidence, index) => {
    const targets = evidence.targetKind === 'character' ? characterKeys : relationshipKeys
    if (!targets.has(evidence.targetKey)) {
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
    Object.keys(snapshot.layouts[mode].positions).forEach((key) => {
      if (!characterKeys.has(key)) {
        addIssue(context, ['layouts', mode, 'positions', key], `Unknown character key: ${key}`)
      }
    })
  }
})

export class ImportValidationError extends Error {
  constructor(message: string, override readonly cause?: unknown) {
    super(message)
    this.name = 'ImportValidationError'
  }
}

function assertJsonDepth(value: unknown, depth = 0): void {
  if (depth > IMPORT_MAX_DEPTH) throw new ImportValidationError(`JSON nesting exceeds ${IMPORT_MAX_DEPTH}`)
  if (!value || typeof value !== 'object') return
  for (const child of Object.values(value)) assertJsonDepth(child, depth + 1)
}

export function parseImportJson(rawJson: string): ImportSnapshot {
  if (new TextEncoder().encode(rawJson).byteLength > IMPORT_MAX_BYTES) {
    throw new ImportValidationError('Import JSON must not exceed 1 MiB')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawJson)
  } catch (error) {
    throw new ImportValidationError('Import JSON is invalid', error)
  }

  assertJsonDepth(parsed)
  const result = importSnapshotSchema.safeParse(parsed)
  if (!result.success) throw new ImportValidationError('Import snapshot is invalid', result.error)
  return result.data
}

export type ImportSnapshot = z.infer<typeof importSnapshotSchema>
