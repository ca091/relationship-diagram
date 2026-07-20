import { z } from 'zod'

import {
  characterSchema,
  factionSchema,
  relationshipSchema
} from './graph.schema'

const workReferenceSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1)
})

const revisionReferenceSchema = z.object({
  id: z.string().min(1),
  version: z.number().int().positive()
})

export const publicCharacterDetailSchema = z.object({
  schemaVersion: z.literal(1),
  work: workReferenceSchema,
  revision: revisionReferenceSchema,
  character: characterSchema,
  faction: factionSchema.optional()
}).superRefine((detail, context) => {
  if (!detail.faction) return

  if (!detail.character.factionKey) {
    context.addIssue({
      code: 'custom',
      path: ['faction'],
      message: 'Faction is not allowed when character has no factionKey'
    })
    return
  }

  if (detail.faction.key !== detail.character.factionKey) {
    context.addIssue({
      code: 'custom',
      path: ['faction', 'key'],
      message: 'Faction does not match character factionKey'
    })
  }
})

export const publicRelationshipDetailSchema = z.object({
  schemaVersion: z.literal(1),
  work: workReferenceSchema,
  revision: revisionReferenceSchema,
  relationship: relationshipSchema,
  source: z.object({ key: z.string().min(1), name: z.string().min(1) }),
  target: z.object({ key: z.string().min(1), name: z.string().min(1) })
}).superRefine((detail, context) => {
  if (detail.source.key !== detail.relationship.sourceKey) {
    context.addIssue({
      code: 'custom',
      path: ['source', 'key'],
      message: 'Source does not match relationship sourceKey'
    })
  }
  if (detail.target.key !== detail.relationship.targetKey) {
    context.addIssue({
      code: 'custom',
      path: ['target', 'key'],
      message: 'Target does not match relationship targetKey'
    })
  }
})

export type PublicCharacterDetail = z.infer<typeof publicCharacterDetailSchema>
export type PublicRelationshipDetail = z.infer<typeof publicRelationshipDetailSchema>
