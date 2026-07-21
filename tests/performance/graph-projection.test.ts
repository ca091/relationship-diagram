// @vitest-environment node

import { performance } from 'node:perf_hooks'
import { describe, expect, it } from 'vitest'

import { workGraphSchema } from '../../app/features/graph/graph.schema'
import { projectGraph } from '../../app/features/graph/projection'

const characterCount = 100
const relationshipCount = 500

const referenceGraph = workGraphSchema.parse({
  schemaVersion: 2,
  work: {
    id: 'performance-work',
    slug: 'performance-work',
    title: 'Performance Reference',
    unitType: 'chapter',
    totalUnits: 40
  },
  revision: { id: 'performance-revision', version: 1 },
  factions: Array.from({ length: 5 }, (_, index) => ({
    key: `faction-${index}`,
    name: `Faction ${index}`,
    order: index
  })),
  characters: Array.from({ length: characterCount }, (_, index) => ({
    key: `character-${index}`,
    name: `Character ${index}`,
    aliases: index % 10 === 0 ? [`Alias ${index}`] : [],
    summary: `Reference character ${index}`,
    factionKey: `faction-${index % 5}`,
    importance: ((index % 3) + 1) as 1 | 2 | 3,
    introducedAt: (index % 20) + 1,
    revealedAt: (index % 20) + 1
  })),
  relationships: Array.from({ length: relationshipCount }, (_, index) => {
    const sourceIndex = index % characterCount
    const distance = Math.floor(index / characterCount) + 1
    const targetIndex = (sourceIndex + distance) % characterCount
    return {
      key: `relationship-${sourceIndex}-${targetIndex}-${distance}`,
      sourceKey: `character-${sourceIndex}`,
      targetKey: `character-${targetIndex}`,
      type: ['family', 'romance', 'friend', 'enemy', 'mentor'][index % 5],
      label: `Relation ${index}`,
      directed: index % 2 === 0,
      strength: ((index % 3) + 1) as 1 | 2 | 3,
      activeFrom: (index % 20) + 1,
      activeTo: (index % 20) + 20,
      revealedAt: (index % 20) + 1
    }
  }),
  layouts: {
    faction: {
      positions: Object.fromEntries(Array.from({ length: characterCount }, (_, index) => [
        `character-${index}`,
        { x: (index % 10) * 120, y: Math.floor(index / 10) * 100 }
      ]))
    }
  }
})

describe('graph projection performance', () => {
  it('projects the valid 100-person/500-edge reference graph within 100ms', () => {
    expect(referenceGraph.characters).toHaveLength(characterCount)
    expect(referenceGraph.relationships).toHaveLength(relationshipCount)

    projectGraph(referenceGraph, { mode: 'progress', unit: 20 })
    const started = performance.now()
    const projected = projectGraph(referenceGraph, { mode: 'progress', unit: 20 })
    const elapsed = performance.now() - started

    expect(projected.characters.length).toBeGreaterThan(0)
    expect(projected.relationships.length).toBeGreaterThan(0)
    expect(elapsed).toBeLessThan(100)
  })
})
