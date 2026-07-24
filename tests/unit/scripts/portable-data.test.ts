// @vitest-environment node

import cytoscape from 'cytoscape'
import { describe, expect, it } from 'vitest'

import { fictionalSnapshot } from '../../fixtures/fictional-work'
import { createPortableWorkExport } from '../../../scripts/graph-data/portable-data'

describe('portable graph data', () => {
  it('produces elements accepted directly by headless Cytoscape', () => {
    const exported = createPortableWorkExport({
      work: {
        id: 'work-the-signal',
        slug: fictionalSnapshot.work.slug
      },
      snapshot: {
        id: 'revision-1',
        version: 1,
        payload: fictionalSnapshot
      }
    }, fictionalSnapshot.work.slug, '/repo/data')
    const elements = JSON.parse(exported.cytoscapeJson)
    const graph = cytoscape({ headless: true, elements })

    expect(graph.nodes()).toHaveLength(5)
    expect(graph.edges()).toHaveLength(2)
    expect(graph.getElementById('character:aria').parent().id()).toBe('faction:wardens')

    graph.destroy()
  })
})
