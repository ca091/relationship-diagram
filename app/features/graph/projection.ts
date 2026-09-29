import type { GraphViewState, ProjectedGraph, WorkGraphDTO } from './graph.schema'

const hasValues = <T>(values: readonly T[] | undefined): values is readonly T[] => Boolean(values?.length)

export function projectGraph(graph: WorkGraphDTO, state: GraphViewState): ProjectedGraph {
  let characters = state.mode === 'full'
    ? [...graph.characters]
    : graph.characters.filter(character => (
        character.revealedAt <= state.unit
        && (!character.activeRanges || character.activeRanges.some(range => (
          range.from <= state.unit && state.unit <= range.to
        )))
      ))

  if (hasValues(state.factionKeys)) {
    const factionKeys = new Set(state.factionKeys)
    characters = characters.filter(character => character.factionKey && factionKeys.has(character.factionKey))
  }

  const visibleCharacterKeys = new Set(characters.map(character => character.key))
  let relationships = (state.mode === 'full'
    ? graph.relationships
    : graph.relationships.filter(relationship => (
        relationship.revealedAt <= state.unit
        && relationship.activeFrom <= state.unit
        && (relationship.activeTo === undefined || relationship.activeTo >= state.unit)
      )))
    .filter(relationship => (
      visibleCharacterKeys.has(relationship.sourceKey)
      && visibleCharacterKeys.has(relationship.targetKey)
    ))

  if (hasValues(state.relationshipTypes)) {
    const relationshipTypes = new Set(state.relationshipTypes)
    relationships = relationships.filter(relationship => relationshipTypes.has(relationship.type))
  }

  if (state.focusCharacterKey && visibleCharacterKeys.has(state.focusCharacterKey)) {
    const focusKey = state.focusCharacterKey
    relationships = relationships.filter(relationship => (
      relationship.sourceKey === focusKey || relationship.targetKey === focusKey
    ))
    const focusedCharacterKeys = new Set([focusKey])

    for (const relationship of relationships) {
      focusedCharacterKeys.add(relationship.sourceKey)
      focusedCharacterKeys.add(relationship.targetKey)
    }

    characters = characters.filter(character => focusedCharacterKeys.has(character.key))
  }

  const projectedGraph = {
    ...graph,
    characters,
    relationships,
    projection: { mode: state.mode, unit: state.unit }
  }

  // The private brand makes this the only public projection construction boundary.
  return projectedGraph as unknown as ProjectedGraph
}
