import cytoscape from 'cytoscape'
import { describe, expect, it } from 'vitest'

import { toCytoscapeElements } from '../../../app/features/graph/cytoscape-elements'
import { cytoscapeStyles, relationshipColors } from '../../../app/features/graph/cytoscape-styles'
import { projectGraph } from '../../../app/features/graph/projection'
import { fictionalWork } from '../../fixtures/fictional-work'

const projectedWork = () => projectGraph(fictionalWork, { mode: 'full', unit: 1 })

const hasOwnProperty = (value: object, property: string) => Object.prototype.hasOwnProperty.call(value, property)

describe('toCytoscapeElements', () => {
  it('creates unique, deterministically ordered elements with resolvable relationship endpoints', () => {
    const elements = toCytoscapeElements(projectedWork(), { layoutMode: 'faction' })
    const ids = elements.map(element => element.data.id)
    const edgeElements = elements.filter(element => element.group === 'edges')

    expect(ids).toEqual([
      'faction:wardens',
      'faction:freefolk',
      'character:aria',
      'character:borin',
      'character:cato',
      'relationship:aria:friend:borin',
      'relationship:aria:enemy:cato'
    ])
    expect(new Set(ids).size).toBe(ids.length)
    for (const edge of edgeElements) {
      expect(ids).toContain(edge.data.source)
      expect(ids).toContain(edge.data.target)
    }
  })

  it('orders visible faction parents by order and preserves source order for ties', () => {
    const graph = projectGraph({
      ...fictionalWork,
      factions: [
        { ...fictionalWork.factions[1], order: 1 },
        { ...fictionalWork.factions[0], order: 1 }
      ]
    }, { mode: 'full', unit: 1 })

    const elements = toCytoscapeElements(graph, { layoutMode: 'faction' })

    expect(elements.slice(0, 2).map(element => element.data.id)).toEqual([
      'faction:freefolk',
      'faction:wardens'
    ])
  })

  it('creates only valid compound parents for visible factions', () => {
    const graph = projectGraph(fictionalWork, { mode: 'progress', unit: 1 })
    const elements = toCytoscapeElements(graph, { layoutMode: 'faction' })
    const factionElements = elements.filter(element => element.data.kind === 'faction')
    const characterElements = elements.filter(element => element.data.kind === 'character')
    const factionIds = new Set(factionElements.map(element => element.data.id))

    expect(factionElements.map(element => element.data)).toEqual([
      {
        id: 'faction:wardens',
        kind: 'faction',
        factionKey: 'wardens',
        label: 'Wardens'
      }
    ])
    for (const character of characterElements) {
      if (hasOwnProperty(character.data, 'parent')) {
        expect(factionIds).toContain(character.data.parent)
      }
    }
  })

  it('does not create faction elements or parent properties in free mode', () => {
    const elements = toCytoscapeElements(projectedWork(), { layoutMode: 'free' })
    const characterElements = elements.filter(element => element.data.kind === 'character')

    expect(elements.some(element => element.data.kind === 'faction')).toBe(false)
    for (const character of characterElements) {
      expect(hasOwnProperty(character.data, 'parent')).toBe(false)
    }
  })

  it('selects saved positions for the active layout mode without mutating its input', () => {
    const rawGraph = structuredClone(fictionalWork)
    const before = structuredClone(rawGraph)
    const graph = projectGraph(rawGraph, { mode: 'full', unit: 1 })

    const factionElements = toCytoscapeElements(graph, { layoutMode: 'faction' })
    const freeElements = toCytoscapeElements(graph, { layoutMode: 'free' })
    const factionAria = factionElements.find(element => element.data.id === 'character:aria')
    const freeAria = freeElements.find(element => element.data.id === 'character:aria')

    expect(factionAria?.position).toEqual({ x: 20, y: 30 })
    expect(freeAria?.position).toEqual({ x: 120, y: 130 })
    if (!factionAria?.position) throw new Error('Expected a saved position for Aria')
    factionAria.position.x = 999
    expect(graph.layouts.faction?.positions.aria?.x).toBe(20)
    expect(rawGraph).toEqual(before)
  })

  it('keeps character and relationship data lightweight while exposing presentation classes', () => {
    const elements = toCytoscapeElements(projectedWork(), { layoutMode: 'faction' })
    const aria = elements.find(element => element.data.id === 'character:aria')
    const friend = elements.find(element => element.data.id === 'relationship:aria:friend:borin')
    const enemy = elements.find(element => element.data.id === 'relationship:aria:enemy:cato')

    expect(aria?.data).toMatchObject({
      id: 'character:aria',
      kind: 'character',
      characterKey: 'aria',
      label: 'Aria Venn',
      factionKey: 'wardens',
      importance: 3
    })
    expect(aria?.data).not.toHaveProperty('aliases')
    expect(aria?.data).not.toHaveProperty('summary')
    expect(aria?.data).not.toHaveProperty('evidence')
    expect(friend?.data).toMatchObject({
      id: 'relationship:aria:friend:borin',
      kind: 'relationship',
      relationshipKey: 'aria:friend:borin',
      source: 'character:aria',
      target: 'character:borin',
      relationType: 'friend',
      label: 'Trusted allies',
      directed: false,
      strength: 2,
      activeFrom: 2,
      revealedAt: 2
    })
    expect(friend?.data).not.toHaveProperty('summary')
    expect(friend?.data).not.toHaveProperty('evidence')
    expect(friend?.classes).toBe('relationship relationship--friend')
    expect(enemy?.classes).toBe('relationship relationship--enemy is-directed is-historical')
  })

  it('does not mark a relationship ending at the effective display unit as historical', () => {
    const graph = projectGraph({
      ...fictionalWork,
      relationships: [{ ...fictionalWork.relationships[1], activeTo: fictionalWork.work.totalUnits }]
    }, { mode: 'full', unit: 1 })

    const elements = toCytoscapeElements(graph, { layoutMode: 'faction' })
    const enemy = elements.find(element => element.data.id === 'relationship:aria:enemy:cato')

    expect(enemy?.classes).not.toContain('is-historical')
  })

  it('initializes a valid headless Cytoscape graph from the adapter output', () => {
    const elements = toCytoscapeElements(projectedWork(), { layoutMode: 'faction' })
    const graph = cytoscape({
      headless: true,
      styleEnabled: true,
      elements,
      style: cytoscapeStyles
    })

    try {
      const directedRelationship = graph.getElementById('relationship:aria:enemy:cato')

      expect(graph.elements()).toHaveLength(elements.length)
      expect(graph.getElementById('relationship:aria:friend:borin').source().id()).toBe('character:aria')
      expect(graph.getElementById('relationship:aria:friend:borin').target().id()).toBe('character:borin')
      expect(graph.getElementById('character:aria').parent().id()).toBe('faction:wardens')
      expect(directedRelationship.style('target-arrow-color')).toBe(directedRelationship.style('line-color'))
      const character = graph.getElementById('character:aria')
      const baseNodeBorder = character.style('border-color')
      const baseNodeBorderWidth = Number(character.style('border-width').replace('px', ''))
      const baseEdgeWidth = Number(directedRelationship.style('width').replace('px', ''))
      const baseEdgeColor = directedRelationship.style('line-color')

      character.addClass('is-selected')
      directedRelationship.addClass('is-muted is-selected')
      expect(directedRelationship.style('opacity')).toBe('1')
      expect(character.style('border-color')).not.toBe(baseNodeBorder)
      expect(Number(character.style('border-width').replace('px', ''))).toBeGreaterThan(baseNodeBorderWidth)
      expect(Number(directedRelationship.style('width').replace('px', ''))).toBeGreaterThan(baseEdgeWidth)
      expect(directedRelationship.style('line-color')).toBe(baseEdgeColor)
      expect(directedRelationship.style('target-arrow-color')).toBe(baseEdgeColor)
    } finally {
      graph.destroy()
    }
  })
})

describe('cytoscapeStyles', () => {
  it('provides typed selectors for graph state without undefined style values', () => {
    const selectors = cytoscapeStyles.map(block => block.selector)

    expect(selectors).toEqual(expect.arrayContaining([
      'node.character',
      'node.faction',
      'edge.relationship',
      'edge.relationship--family',
      'edge.relationship--romance',
      'edge.relationship--friend',
      'edge.relationship--enemy',
      'edge.relationship--mentor',
      'edge.relationship--loyalty',
      'edge.relationship--control',
      'edge.relationship--other',
      'edge.is-directed',
      'node.is-selected',
      'edge.is-selected',
      'edge.is-contextual',
      'node.character.is-contextual',
      'node.character[importance = 3]',
      '.is-historical',
      '.is-selected',
      '.is-muted'
    ]))
    expect(selectors.indexOf('.is-muted')).toBeLessThan(selectors.indexOf('.is-selected'))

    for (const [relationshipType, color] of Object.entries(relationshipColors)) {
      const selector = `edge.relationship--${relationshipType}`
      expect(cytoscapeStyles.find(block => block.selector === selector)?.style).toMatchObject({
        'line-color': color,
        'target-arrow-color': color
      })
    }

    expect(cytoscapeStyles.find(block => block.selector === 'edge.relationship')?.style)
      .toMatchObject({ label: '' })
    expect(cytoscapeStyles.find(block => block.selector === 'edge.is-contextual')?.style)
      .toMatchObject({ label: 'data(label)', 'min-zoomed-font-size': 3 })

    for (const block of cytoscapeStyles) {
      expect(Object.values(block.style)).not.toContain(undefined)
    }
  })
})
