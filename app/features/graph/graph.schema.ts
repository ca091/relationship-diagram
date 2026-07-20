import { z } from 'zod'

export const relationshipTypeSchema = z.enum([
  'family',
  'romance',
  'friend',
  'enemy',
  'mentor',
  'loyalty',
  'control',
  'other'
])

export const factionSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1).optional(),
  order: z.number().int()
})

export const characterSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  aliases: z.array(z.string().min(1)),
  summary: z.string().min(1),
  avatarUrl: z.string().url().optional(),
  factionKey: z.string().min(1).optional(),
  importance: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  introducedAt: z.number().int().positive(),
  revealedAt: z.number().int().positive()
})

export const relationshipSchema = z.object({
  key: z.string().min(1),
  sourceKey: z.string().min(1),
  targetKey: z.string().min(1),
  type: z.enum(['family', 'romance', 'friend', 'enemy', 'mentor', 'loyalty', 'control', 'other']),
  label: z.string().min(1),
  directed: z.boolean(),
  strength: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  activeFrom: z.number().int().positive(),
  activeTo: z.number().int().positive().optional(),
  revealedAt: z.number().int().positive(),
  summary: z.string().optional()
})

export const layoutSchema = z.object({
  mode: z.enum(['faction', 'free']),
  positions: z.record(
    z.string().min(1),
    z.object({
      x: z.number().finite(),
      y: z.number().finite()
    })
  )
})

export const workGraphSchema = z.object({
  schemaVersion: z.literal(1),
  work: z.object({
    id: z.string().min(1),
    slug: z.string().min(1),
    title: z.string().min(1),
    unitType: z.enum(['episode', 'chapter']),
    totalUnits: z.number().int().positive()
  }),
  revision: z.object({
    id: z.string().min(1),
    version: z.number().int().positive()
  }),
  factions: z.array(factionSchema),
  characters: z.array(characterSchema),
  relationships: z.array(relationshipSchema),
  layout: layoutSchema.optional()
})

export const graphViewStateSchema = z.object({
  mode: z.enum(['progress', 'full']),
  unit: z.number().int().positive(),
  factionKeys: z.array(z.string().min(1)).optional(),
  relationshipTypes: z.array(relationshipTypeSchema).optional(),
  focusCharacterKey: z.string().min(1).optional()
})

export type RelationshipType = z.infer<typeof relationshipTypeSchema>
export type Faction = z.infer<typeof factionSchema>
export type Character = z.infer<typeof characterSchema>
export type Relationship = z.infer<typeof relationshipSchema>
export type Layout = z.infer<typeof layoutSchema>
export type WorkGraphDTO = z.infer<typeof workGraphSchema>
export type GraphViewState = z.infer<typeof graphViewStateSchema>
export type ProjectedGraph = WorkGraphDTO
