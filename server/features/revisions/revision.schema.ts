import { z } from 'zod'

import {
  layoutPositionsSchema,
  relationshipTypeSchema
} from '../../../app/features/graph/graph.schema'

export const contentOriginSchema = z.enum(['manual', 'ai'])
export const reviewStatusSchema = z.enum(['confirmed', 'needs_review', 'rejected'])
export const revisionStatusSchema = z.enum(['draft', 'review', 'published', 'archived'])
export const mutableRevisionStatusSchema = z.enum(['draft', 'review'])
export const evidenceTargetKindSchema = z.enum(['character', 'relationship'])
export const layoutModeSchema = z.enum(['faction', 'free'])

export const contentVersionSchema = z.number().int().positive()
export const stableKeySchema = z.string()
  .trim()
  .min(1)
  .max(255)
  .regex(/^[a-z0-9]+(?:[-_:][a-z0-9]+)*$/)

const optionalTrimmedText = (maximum: number) => z.string()
  .trim()
  .min(1)
  .max(maximum)
  .optional()

export const workMetadataSchema = z.object({
  originalTitle: optionalTrimmedText(300),
  description: optionalTrimmedText(4000),
  year: z.number().int().min(1).max(9999).optional(),
  coverUrl: z.string().trim().url().max(2000).optional()
})

export const workCreateSchema = z.object({
  slug: z.string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(1).max(300),
  unitType: z.enum(['episode', 'chapter']),
  totalUnits: z.number().int().positive().max(100_000)
}).extend(workMetadataSchema.shape)

export const provenanceSchema = z.object({
  origin: contentOriginSchema.default('manual'),
  reviewStatus: reviewStatusSchema.default('confirmed')
})

const orderedEntitySchema = z.object({
  stableKey: stableKeySchema,
  sortOrder: z.number().int()
}).extend(provenanceSchema.shape)

export const factionCreateSchema = orderedEntitySchema.extend({
  name: z.string().trim().min(1).max(300),
  description: optionalTrimmedText(2000)
})

export const factionUpdateSchema = factionCreateSchema
  .omit({ stableKey: true })
  .partial()

export const characterCreateSchema = orderedEntitySchema.extend({
  name: z.string().trim().min(1).max(300),
  aliases: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
  summary: z.string().trim().min(1).max(4000),
  avatarUrl: z.string().trim().url().max(2000).optional(),
  factionKey: stableKeySchema.optional(),
  importance: z.number().int().min(1).max(3),
  introducedAt: z.number().int().positive(),
  revealedAt: z.number().int().positive()
})

export const characterUpdateSchema = characterCreateSchema
  .omit({ stableKey: true })
  .partial()

export const relationshipCreateSchema = orderedEntitySchema.extend({
  sourceKey: stableKeySchema,
  targetKey: stableKeySchema,
  type: relationshipTypeSchema,
  label: z.string().trim().min(1).max(300),
  directed: z.boolean(),
  strength: z.number().int().min(1).max(3),
  activeFrom: z.number().int().positive(),
  activeTo: z.number().int().positive().optional(),
  revealedAt: z.number().int().positive(),
  summary: optionalTrimmedText(4000)
})

export const relationshipUpdateSchema = relationshipCreateSchema
  .omit({ stableKey: true })
  .partial()

export const sourceCreateSchema = z.object({
  stableKey: stableKeySchema,
  url: z.string().trim().url().max(2000),
  title: z.string().trim().min(1).max(500),
  domain: z.string().trim().min(1).max(255),
  retrievedAt: z.coerce.date().optional(),
  excerpt: optionalTrimmedText(1000)
})

export const sourceUpdateSchema = sourceCreateSchema
  .omit({ stableKey: true })
  .partial()

export const evidenceCreateSchema = z.object({
  targetKind: evidenceTargetKindSchema,
  targetKey: stableKeySchema,
  sourceId: z.string().uuid()
})

export const layoutUpdateSchema = z.object({
  mode: layoutModeSchema,
  positions: layoutPositionsSchema
})

export const versionedMutationSchema = z.object({
  contentVersion: contentVersionSchema
})

export const revisionStatusUpdateBodySchema = versionedMutationSchema.extend({
  status: mutableRevisionStatusSchema
})

export const revisionRouteParamsSchema = z.object({
  id: z.string().uuid(),
  revisionId: z.string().uuid()
})

export const workRouteParamsSchema = revisionRouteParamsSchema.pick({ id: true })

export const publishIssueSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  severity: z.enum(['blocking', 'warning']),
  entityKind: z.enum([
    'work',
    'faction',
    'character',
    'relationship',
    'source',
    'evidence',
    'layout'
  ]).optional(),
  entityKey: z.string().optional(),
  path: z.array(z.union([z.string(), z.number()])).optional(),
  message: z.string().min(1)
})

export const revisionValidationResultSchema = z.object({
  revisionId: z.string().uuid(),
  contentVersion: contentVersionSchema,
  issues: z.array(publishIssueSchema)
})

export const publishRevisionBodySchema = z.object({
  contentVersion: contentVersionSchema,
  acknowledgedWarningIds: z.array(z.string().min(1)).default([])
})

export type WorkCreate = z.infer<typeof workCreateSchema>
export type FactionCreate = z.infer<typeof factionCreateSchema>
export type FactionUpdate = z.infer<typeof factionUpdateSchema>
export type CharacterCreate = z.infer<typeof characterCreateSchema>
export type CharacterUpdate = z.infer<typeof characterUpdateSchema>
export type RelationshipCreate = z.infer<typeof relationshipCreateSchema>
export type RelationshipUpdate = z.infer<typeof relationshipUpdateSchema>
export type SourceCreate = z.infer<typeof sourceCreateSchema>
export type SourceUpdate = z.infer<typeof sourceUpdateSchema>
export type EvidenceCreate = z.infer<typeof evidenceCreateSchema>
export type LayoutUpdate = z.infer<typeof layoutUpdateSchema>
export type PublishIssue = z.infer<typeof publishIssueSchema>
export type RevisionValidationResult = z.infer<typeof revisionValidationResultSchema>
export type PublishRevisionBody = z.infer<typeof publishRevisionBodySchema>
