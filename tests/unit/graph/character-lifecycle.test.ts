import { describe, expect, it } from 'vitest'

import { graphViewStateSchema, workGraphSchema } from '../../../app/features/graph/graph.schema'
import { projectGraph } from '../../../app/features/graph/projection'
import { workSnapshotInputSchema } from '../../../app/features/graph/work-snapshot.schema'
import { fictionalSnapshot, fictionalWork } from '../../fixtures/fictional-work'

describe('character lifecycle', () => {
  const input = () => ({
    ...fictionalWork,
    characters: fictionalWork.characters.map(character => character.key === 'borin'
      ? { ...character, activeRanges: [{ from: 2, to: 2 }, { from: 4, to: 4 }] }
      : character)
  })

  it('retires a character and incident edges between cases, then restores active edges on return', () => {
    const graph = workGraphSchema.parse(input())
    expect(projectGraph(graph, { mode: 'progress', unit: 2 }).relationships.map(item => item.key))
      .toContain('aria:friend:borin')
    expect(projectGraph(graph, { mode: 'progress', unit: 3 }).characters.map(item => item.key))
      .not.toContain('borin')
    expect(projectGraph(graph, { mode: 'progress', unit: 3 }).relationships.map(item => item.key))
      .not.toContain('aria:friend:borin')
    expect(projectGraph(graph, { mode: 'progress', unit: 4 }).relationships.map(item => item.key))
      .toContain('aria:friend:borin')
    expect(projectGraph(graph, { mode: 'full', unit: 1 }).characters).toHaveLength(3)
  })

  it('supports the empty boundary before the first chapter without changing legacy cumulative visibility', () => {
    expect(graphViewStateSchema.safeParse({ mode: 'progress', unit: 0 }).success).toBe(true)
    expect(projectGraph(fictionalWork, { mode: 'progress', unit: 0 }).characters).toEqual([])
    expect(projectGraph(fictionalWork, { mode: 'progress', unit: 4 }).characters).toHaveLength(3)
  })

  it('rejects backwards, overlapping, unsorted and out-of-work ranges in both contracts', () => {
    for (const activeRanges of [
      [{ from: 3, to: 2 }],
      [{ from: 1, to: 3 }, { from: 3, to: 4 }],
      [{ from: 4, to: 4 }, { from: 1, to: 2 }],
      [{ from: 1, to: 5 }],
      []
    ]) {
      const characters = input().characters.map(character => ({ ...character, activeRanges }))
      expect(workGraphSchema.safeParse({ ...fictionalWork, characters }).success).toBe(false)
      expect(workSnapshotInputSchema.safeParse({ ...fictionalSnapshot, characters }).success).toBe(false)
    }
  })

  it('still respects revelation when an active interval starts earlier', () => {
    const graph = workGraphSchema.parse({
      ...input(),
      characters: input().characters.map(character => ({ ...character, revealedAt: 4 }))
    })
    expect(projectGraph(graph, { mode: 'progress', unit: 2 }).characters).toEqual([])
  })
})
