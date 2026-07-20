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

    expect(projected.characters.map(item => item.key)).toEqual(['aria', 'borin', 'cato'])
    expect(projected.relationships.map(item => item.key)).toEqual([
      'aria:friend:borin',
      'aria:enemy:cato'
    ])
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
    expect(projected.layout).toBe(graph.layout)
  })

  it('rejects representative invalid DTO shapes and ranges', () => {
    const invalidSchemaVersion = { ...fictionalWork, schemaVersion: 2 }
    const invalidImportance = {
      ...fictionalWork,
      characters: [{ ...fictionalWork.characters[0], importance: 4 }]
    }
    const invalidPosition = {
      ...fictionalWork,
      layout: {
        ...fictionalWork.layout,
        positions: { ...fictionalWork.layout.positions, aria: { x: Infinity, y: 0 } }
      }
    }

    expect(workGraphSchema.safeParse(invalidSchemaVersion).success).toBe(false)
    expect(workGraphSchema.safeParse(invalidImportance).success).toBe(false)
    expect(workGraphSchema.safeParse(invalidPosition).success).toBe(false)
  })
})
