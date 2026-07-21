import { describe, expect, it } from 'vitest'

import { workGraphSchema } from '../../../app/features/graph/graph.schema'
import { projectGraph } from '../../../app/features/graph/projection'
import { fictionalWork } from '../../fixtures/fictional-work'

describe('projectGraph', () => {
  it('shows revealed characters and active revealed relationships in progress mode', () => {
    const projected = projectGraph(fictionalWork, { mode: 'progress', unit: 2 })

    expect(projected.characters.map(item => item.key)).toEqual(['aria', 'borin'])
    expect(projected.relationships.map(item => item.key)).toEqual(['aria:friend:borin'])
  })

  it('shows every character and historical relationship in full mode', () => {
    const projected = projectGraph(fictionalWork, { mode: 'full', unit: 1 })

    expect(projected.projection).toEqual({ mode: 'full', unit: 1 })
    expect(projected.characters.map(item => item.key)).toEqual(['aria', 'borin', 'cato'])
    expect(projected.relationships.map(item => item.key)).toEqual([
      'aria:friend:borin',
      'aria:enemy:cato'
    ])
  })

  it('preserves the progress display state on the branded projection', () => {
    const projected = projectGraph(fictionalWork, { mode: 'progress', unit: 2 })

    expect(projected.projection).toEqual({ mode: 'progress', unit: 2 })
  })

  it('removes faction-hidden endpoints and their relationships', () => {
    const projected = projectGraph(fictionalWork, {
      mode: 'full',
      unit: 1,
      factionKeys: ['freefolk']
    })

    expect(projected.characters.map(item => item.key)).toEqual(['borin'])
    expect(projected.relationships).toEqual([])
  })

  it('keeps otherwise visible characters when filtering relationship types', () => {
    const projected = projectGraph(fictionalWork, {
      mode: 'full',
      unit: 1,
      relationshipTypes: ['friend']
    })

    expect(projected.characters.map(item => item.key)).toEqual(['aria', 'borin', 'cato'])
    expect(projected.relationships.map(item => item.key)).toEqual(['aria:friend:borin'])
  })

  it('focuses a visible character on its direct neighbors after other filters', () => {
    const projected = projectGraph(fictionalWork, {
      mode: 'full',
      unit: 1,
      focusCharacterKey: 'borin'
    })

    expect(projected.characters.map(item => item.key)).toEqual(['aria', 'borin'])
    expect(projected.relationships.map(item => item.key)).toEqual(['aria:friend:borin'])
  })

  it('applies focus after relationship type filters', () => {
    const projected = projectGraph(fictionalWork, {
      mode: 'full',
      unit: 1,
      relationshipTypes: ['friend'],
      focusCharacterKey: 'aria'
    })

    expect(projected.characters.map(item => item.key)).toEqual(['aria', 'borin'])
    expect(projected.relationships.map(item => item.key)).toEqual(['aria:friend:borin'])
  })

  it('does not focus unknown or hidden characters', () => {
    const fullGraph = projectGraph(fictionalWork, { mode: 'full', unit: 1 })
    const progressGraph = projectGraph(fictionalWork, { mode: 'progress', unit: 2 })

    expect(projectGraph(fictionalWork, {
      mode: 'full',
      unit: 1,
      focusCharacterKey: 'unknown'
    })).toEqual(fullGraph)
    expect(projectGraph(fictionalWork, {
      mode: 'progress',
      unit: 2,
      focusCharacterKey: 'cato'
    })).toEqual(progressGraph)
  })

  it('excludes ended relationships from later progress units while retaining them in full mode', () => {
    const progressGraph = projectGraph(fictionalWork, { mode: 'progress', unit: 4 })
    const fullGraph = projectGraph(fictionalWork, { mode: 'full', unit: 4 })

    expect(progressGraph.relationships.map(item => item.key)).toEqual(['aria:friend:borin'])
    expect(fullGraph.relationships.map(item => item.key)).toContain('aria:enemy:cato')
  })

  it('hides a future-revealed relationship even when both endpoints are visible', () => {
    const graph = {
      ...fictionalWork,
      relationships: [{ ...fictionalWork.relationships[0], revealedAt: 3 }]
    }

    const projected = projectGraph(graph, { mode: 'progress', unit: 2 })

    expect(projected.characters.map(item => item.key)).toEqual(['aria', 'borin'])
    expect(projected.relationships).toEqual([])
  })

  it('hides a future-active relationship even when both endpoints are visible', () => {
    const graph = {
      ...fictionalWork,
      relationships: [{ ...fictionalWork.relationships[0], activeFrom: 3 }]
    }

    const projected = projectGraph(graph, { mode: 'progress', unit: 2 })

    expect(projected.characters.map(item => item.key)).toEqual(['aria', 'borin'])
    expect(projected.relationships).toEqual([])
  })

  it('keeps a relationship active through its activeTo boundary', () => {
    const graph = {
      ...fictionalWork,
      relationships: [{ ...fictionalWork.relationships[0], activeTo: 2 }]
    }

    const projected = projectGraph(graph, { mode: 'progress', unit: 2 })

    expect(projected.relationships.map(item => item.key)).toEqual(['aria:friend:borin'])
  })

  it('treats empty filters as no filters', () => {
    const all = projectGraph(fictionalWork, { mode: 'full', unit: 1 })
    const withEmptyFilters = projectGraph(fictionalWork, {
      mode: 'full',
      unit: 1,
      factionKeys: [],
      relationshipTypes: []
    })

    expect(withEmptyFilters).toEqual(all)
  })

  it('does not mutate its input and returns new data arrays', () => {
    const graph = structuredClone(fictionalWork)
    const state = { mode: 'progress' as const, unit: 2 }
    const before = structuredClone(graph)

    const projected = projectGraph(graph, state)

    expect(graph).toEqual(before)
    expect(projected.characters).not.toBe(graph.characters)
    expect(projected.relationships).not.toBe(graph.relationships)
    expect(projected.work).toBe(graph.work)
    expect(projected.revision).toBe(graph.revision)
    expect(projected.factions).toBe(graph.factions)
    expect(projected.layouts).toBe(graph.layouts)
  })

  it('rejects representative invalid DTO shapes and ranges', () => {
    const invalidSchemaVersion = { ...fictionalWork, schemaVersion: 1 }
    const invalidImportance = {
      ...fictionalWork,
      characters: [{ ...fictionalWork.characters[0], importance: 4 }]
    }
    const invalidPosition = {
      ...fictionalWork,
      layouts: {
        ...fictionalWork.layouts,
        faction: {
          positions: {
            ...fictionalWork.layouts.faction.positions,
            aria: { x: Infinity, y: 0 }
          }
        }
      }
    }

    expect(workGraphSchema.safeParse(invalidSchemaVersion).success).toBe(false)
    expect(workGraphSchema.safeParse(invalidImportance).success).toBe(false)
    expect(workGraphSchema.safeParse(invalidPosition).success).toBe(false)
  })

  it('rejects duplicate stable keys and dangling graph references', () => {
    const invalidGraph = {
      ...fictionalWork,
      factions: [...fictionalWork.factions, { ...fictionalWork.factions[0] }],
      characters: [
        { ...fictionalWork.characters[0], factionKey: 'missing-faction' },
        ...fictionalWork.characters.slice(1),
        { ...fictionalWork.characters[0] }
      ],
      relationships: [
        { ...fictionalWork.relationships[0], sourceKey: 'missing-source', targetKey: 'missing-target' },
        ...fictionalWork.relationships,
        { ...fictionalWork.relationships[0] }
      ]
    }

    const result = workGraphSchema.safeParse(invalidGraph)

    expect(result.success).toBe(false)
    if (result.success) return

    expect(result.error.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: ['factions', 2, 'key'], message: 'Duplicate faction key: wardens' }),
      expect.objectContaining({ path: ['characters', 0, 'factionKey'], message: 'Unknown faction key: missing-faction' }),
      expect.objectContaining({ path: ['characters', 3, 'key'], message: 'Duplicate character key: aria' }),
      expect.objectContaining({ path: ['relationships', 0, 'sourceKey'], message: 'Unknown character key: missing-source' }),
      expect.objectContaining({ path: ['relationships', 0, 'targetKey'], message: 'Unknown character key: missing-target' }),
      expect.objectContaining({ path: ['relationships', 3, 'key'], message: 'Duplicate relationship key: aria:friend:borin' })
    ]))
  })

  it('rejects invalid timeline ranges against the work total', () => {
    const invalidGraph = {
      ...fictionalWork,
      characters: [
        { ...fictionalWork.characters[0], introducedAt: 5, revealedAt: 5 },
        ...fictionalWork.characters.slice(1)
      ],
      relationships: [
        {
          ...fictionalWork.relationships[1],
          activeFrom: 5,
          activeTo: 4,
          revealedAt: 5
        },
        { ...fictionalWork.relationships[0], activeTo: 5 }
      ]
    }

    const result = workGraphSchema.safeParse(invalidGraph)

    expect(result.success).toBe(false)
    if (result.success) return

    expect(result.error.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: ['characters', 0, 'introducedAt'], message: 'Must not exceed work.totalUnits (4)' }),
      expect.objectContaining({ path: ['characters', 0, 'revealedAt'], message: 'Must not exceed work.totalUnits (4)' }),
      expect.objectContaining({ path: ['relationships', 0, 'activeFrom'], message: 'Must not exceed work.totalUnits (4)' }),
      expect.objectContaining({ path: ['relationships', 0, 'activeTo'], message: 'activeTo must be greater than or equal to activeFrom' }),
      expect.objectContaining({ path: ['relationships', 0, 'revealedAt'], message: 'Must not exceed work.totalUnits (4)' }),
      expect.objectContaining({ path: ['relationships', 1, 'activeTo'], message: 'Must not exceed work.totalUnits (4)' })
    ]))
  })
})
