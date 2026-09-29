import type {
  Character,
  Faction,
  Relationship,
  WorkGraphDTO
} from '../../../app/features/graph/graph.schema'

export interface PublicCharacterDetailDTO {
  readonly schemaVersion: 1
  readonly work: Pick<WorkGraphDTO['work'], 'slug' | 'title'>
  readonly revision: WorkGraphDTO['revision']
  readonly character: Character
  readonly faction?: Faction
}

export interface PublicRelationshipDetailDTO {
  readonly schemaVersion: 1
  readonly work: Pick<WorkGraphDTO['work'], 'slug' | 'title'>
  readonly revision: WorkGraphDTO['revision']
  readonly relationship: Relationship
  readonly source: Pick<Character, 'key' | 'name'>
  readonly target: Pick<Character, 'key' | 'name'>
}

function toPublicCharacter(character: Character): Character {
  return {
    key: character.key,
    name: character.name,
    aliases: character.aliases,
    summary: character.summary,
    ...(character.avatarUrl === undefined ? {} : { avatarUrl: character.avatarUrl }),
    ...(character.factionKey === undefined ? {} : { factionKey: character.factionKey }),
    importance: character.importance,
    introducedAt: character.introducedAt,
    revealedAt: character.revealedAt,
    ...(character.activeRanges === undefined ? {} : { activeRanges: character.activeRanges })
  }
}

function toPublicFaction(faction: Faction): Faction {
  return {
    key: faction.key,
    name: faction.name,
    ...(faction.description === undefined ? {} : { description: faction.description }),
    order: faction.order
  }
}

function toPublicRelationship(relationship: Relationship): Relationship {
  return {
    key: relationship.key,
    sourceKey: relationship.sourceKey,
    targetKey: relationship.targetKey,
    type: relationship.type,
    label: relationship.label,
    directed: relationship.directed,
    strength: relationship.strength,
    activeFrom: relationship.activeFrom,
    ...(relationship.activeTo === undefined ? {} : { activeTo: relationship.activeTo }),
    revealedAt: relationship.revealedAt,
    ...(relationship.summary === undefined ? {} : { summary: relationship.summary })
  }
}

export function createCharacterDetailDTO(
  graph: WorkGraphDTO,
  character: Character
): PublicCharacterDetailDTO {
  const faction = character.factionKey
    ? graph.factions.find(candidate => candidate.key === character.factionKey)
    : undefined

  return {
    schemaVersion: 1,
    work: { slug: graph.work.slug, title: graph.work.title },
    revision: { id: graph.revision.id, version: graph.revision.version },
    character: toPublicCharacter(character),
    ...(faction ? { faction: toPublicFaction(faction) } : {})
  }
}

export function createRelationshipDetailDTO(
  graph: WorkGraphDTO,
  relationship: Relationship
): PublicRelationshipDetailDTO {
  const source = graph.characters.find(character => character.key === relationship.sourceKey)
  const target = graph.characters.find(character => character.key === relationship.targetKey)

  if (!source || !target) {
    throw new Error('Published graph contains a relationship with missing endpoints')
  }

  return {
    schemaVersion: 1,
    work: { slug: graph.work.slug, title: graph.work.title },
    revision: { id: graph.revision.id, version: graph.revision.version },
    relationship: toPublicRelationship(relationship),
    source: { key: source.key, name: source.name },
    target: { key: target.key, name: target.name }
  }
}
