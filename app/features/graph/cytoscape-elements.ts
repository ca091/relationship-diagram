import type cytoscape from 'cytoscape'

import type { ProjectedGraph } from './graph.schema'

export type CytoscapeLayoutMode = 'faction' | 'free'

export interface CytoscapeElementOptions {
  layoutMode: CytoscapeLayoutMode
}

const factionId = (factionKey: string) => `faction:${factionKey}`
const characterId = (characterKey: string) => `character:${characterKey}`
const relationshipId = (relationshipKey: string) => `relationship:${relationshipKey}`

export function toCytoscapeElements(
  graph: ProjectedGraph,
  options: CytoscapeElementOptions
): cytoscape.ElementDefinition[] {
  const effectiveDisplayUnit = graph.projection.mode === 'full'
    ? graph.work.totalUnits
    : graph.projection.unit
  const visibleFactionKeys = new Set(
    graph.characters.flatMap(character => character.factionKey ? [character.factionKey] : [])
  )
  const factionNodes = graph.factions
    .map((faction, sourceIndex) => ({ faction, sourceIndex }))
    .filter(({ faction }) => visibleFactionKeys.has(faction.key))
    .sort((left, right) => left.faction.order - right.faction.order || left.sourceIndex - right.sourceIndex)
    .map(({ faction }) => ({
      group: 'nodes' as const,
      data: {
        id: factionId(faction.key),
        kind: 'faction',
        factionKey: faction.key,
        label: faction.name
      },
      classes: 'faction'
    }))

  const characterNodes = graph.characters.map(character => {
    const position = graph.layout?.mode === options.layoutMode
      ? graph.layout.positions[character.key]
      : undefined

    return {
      group: 'nodes' as const,
      data: {
        id: characterId(character.key),
        kind: 'character',
        characterKey: character.key,
        label: character.name,
        ...(character.avatarUrl ? { avatarUrl: character.avatarUrl } : {}),
        ...(character.factionKey ? { factionKey: character.factionKey } : {}),
        importance: character.importance,
        ...(options.layoutMode === 'faction' && character.factionKey
          ? { parent: factionId(character.factionKey) }
          : {})
      },
      classes: 'character',
      ...(position ? { position: { ...position } } : {})
    }
  })

  const relationshipEdges = graph.relationships.map(relationship => ({
    group: 'edges' as const,
    data: {
      id: relationshipId(relationship.key),
      kind: 'relationship',
      relationshipKey: relationship.key,
      source: characterId(relationship.sourceKey),
      target: characterId(relationship.targetKey),
      relationType: relationship.type,
      label: relationship.label,
      directed: relationship.directed,
      strength: relationship.strength,
      activeFrom: relationship.activeFrom,
      ...(relationship.activeTo === undefined ? {} : { activeTo: relationship.activeTo }),
      revealedAt: relationship.revealedAt
    },
    classes: [
      'relationship',
      `relationship--${relationship.type}`,
      ...(relationship.directed ? ['is-directed'] : []),
      ...(relationship.activeTo !== undefined && relationship.activeTo < effectiveDisplayUnit
        ? ['is-historical']
        : [])
    ].join(' ')
  }))

  return [
    ...(options.layoutMode === 'faction' ? factionNodes : []),
    ...characterNodes,
    ...relationshipEdges
  ]
}
