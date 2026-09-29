import { z } from 'zod'
import { activeRangesSchema, readingEditionSchema, validateChronology } from './chronology.schema'

export type DeepReadonly<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly (infer Item)[]
    ? readonly DeepReadonly<Item>[]
    : T extends object
      ? { readonly [Key in keyof T]: DeepReadonly<T[Key]> }
      : T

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
  revealedAt: z.number().int().positive(),
  activeRanges: activeRangesSchema.optional()
})

export const relationshipSchema = z.object({
  key: z.string().min(1),
  sourceKey: z.string().min(1),
  targetKey: z.string().min(1),
  type: relationshipTypeSchema,
  label: z.string().min(1),
  directed: z.boolean(),
  strength: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  activeFrom: z.number().int().positive(),
  activeTo: z.number().int().positive().optional(),
  revealedAt: z.number().int().positive(),
  summary: z.string().optional()
})

export const positionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite()
})

export const layoutPositionsSchema = z.record(z.string().min(1), positionSchema)

export const layoutsSchema = z.object({
  faction: z.object({ positions: layoutPositionsSchema }).optional(),
  free: z.object({ positions: layoutPositionsSchema }).optional()
})

const workGraphBaseSchema = z.object({
  schemaVersion: z.literal(2),
  work: z.object({
    id: z.string().min(1),
    slug: z.string().min(1),
    title: z.string().min(1),
    unitType: z.enum(['episode', 'chapter']),
    totalUnits: z.number().int().positive(),
    readingEdition: readingEditionSchema.optional()
  }),
  revision: z.object({
    id: z.string().min(1),
    version: z.number().int().positive()
  }),
  factions: z.array(factionSchema),
  characters: z.array(characterSchema),
  relationships: z.array(relationshipSchema),
  layouts: layoutsSchema
})

const graphIssue = (context: z.RefinementCtx, path: PropertyKey[], message: string) => {
  context.addIssue({ code: 'custom', path, message })
}

const addDuplicateKeyIssues = (
  context: z.RefinementCtx,
  collection: 'factions' | 'characters' | 'relationships',
  label: string,
  items: { key: string }[]
) => {
  const seenKeys = new Set<string>()

  items.forEach((item, index) => {
    if (seenKeys.has(item.key)) {
      graphIssue(context, [collection, index, 'key'], `Duplicate ${label} key: ${item.key}`)
    }
    seenKeys.add(item.key)
  })
}

const validatedWorkGraphSchema = workGraphBaseSchema.superRefine((graph, context) => {
  validateChronology(graph.work, graph.characters, context)
  addDuplicateKeyIssues(context, 'factions', 'faction', graph.factions)
  addDuplicateKeyIssues(context, 'characters', 'character', graph.characters)
  addDuplicateKeyIssues(context, 'relationships', 'relationship', graph.relationships)

  const factionKeys = new Set(graph.factions.map(faction => faction.key))
  const characterKeys = new Set(graph.characters.map(character => character.key))
  const totalUnits = graph.work.totalUnits

  graph.characters.forEach((character, index) => {
    if (character.factionKey && !factionKeys.has(character.factionKey)) {
      graphIssue(context, ['characters', index, 'factionKey'], `Unknown faction key: ${character.factionKey}`)
    }

    for (const field of ['introducedAt', 'revealedAt'] as const) {
      if (character[field] > totalUnits) {
        graphIssue(context, ['characters', index, field], `Must not exceed work.totalUnits (${totalUnits})`)
      }
    }
  })

  graph.relationships.forEach((relationship, index) => {
    for (const [field, characterKey] of [
      ['sourceKey', relationship.sourceKey],
      ['targetKey', relationship.targetKey]
    ] as const) {
      if (!characterKeys.has(characterKey)) {
        graphIssue(context, ['relationships', index, field], `Unknown character key: ${characterKey}`)
      }
    }

    if (relationship.activeTo !== undefined && relationship.activeTo < relationship.activeFrom) {
      graphIssue(context, ['relationships', index, 'activeTo'], 'activeTo must be greater than or equal to activeFrom')
    }

    for (const field of ['activeFrom', 'activeTo', 'revealedAt'] as const) {
      if (relationship[field] !== undefined && relationship[field] > totalUnits) {
        graphIssue(context, ['relationships', index, field], `Must not exceed work.totalUnits (${totalUnits})`)
      }
    }
  })
})

export const workGraphSchema = validatedWorkGraphSchema.transform(graph => (
  graph as DeepReadonly<typeof graph>
))

export const graphViewStateSchema = z.object({
  mode: z.enum(['progress', 'full']),
  unit: z.number().int().nonnegative(),
  factionKeys: z.array(z.string().min(1)).optional(),
  relationshipTypes: z.array(relationshipTypeSchema).optional(),
  focusCharacterKey: z.string().min(1).optional()
})

declare const projectedGraphBrand: unique symbol

export type RelationshipType = z.infer<typeof relationshipTypeSchema>
export type Faction = DeepReadonly<z.infer<typeof factionSchema>>
export type Character = DeepReadonly<z.infer<typeof characterSchema>>
export type Relationship = DeepReadonly<z.infer<typeof relationshipSchema>>
export type Layouts = DeepReadonly<z.infer<typeof layoutsSchema>>
export type WorkGraphDTO = z.output<typeof workGraphSchema>
export type GraphViewState = DeepReadonly<z.infer<typeof graphViewStateSchema>>
export type ProjectedGraph = WorkGraphDTO & {
  readonly projection: Pick<GraphViewState, 'mode' | 'unit'>
  readonly [projectedGraphBrand]: true
}
