export interface CollectionDiff {
  added: string[]
  updated: string[]
  removed: string[]
}

export interface RevisionDiff {
  work: { changed: boolean }
  factions: CollectionDiff
  characters: CollectionDiff
  relationships: CollectionDiff
  sources: CollectionDiff
  evidence: CollectionDiff
  layouts: {
    factionChanged: boolean
    freeChanged: boolean
  }
}

interface StableValue {
  stableKey: string
}

export interface ComparableRevision {
  work: unknown
  factions: readonly StableValue[]
  characters: readonly StableValue[]
  relationships: readonly StableValue[]
  sources: readonly StableValue[]
  evidence: readonly StableValue[]
  layouts: {
    faction?: unknown
    free?: unknown
  }
}

function canonicalize(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, child]) => [key, canonicalize(child)])
    )
  }
  return value
}

function equalValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(canonicalize(left)) === JSON.stringify(canonicalize(right))
}

function collectionDiff(
  baseItems: readonly StableValue[],
  targetItems: readonly StableValue[]
): CollectionDiff {
  const base = new Map(baseItems.map(item => [item.stableKey, item]))
  const target = new Map(targetItems.map(item => [item.stableKey, item]))

  return {
    added: [...target.keys()].filter(key => !base.has(key)).sort(),
    updated: [...target.keys()]
      .filter(key => base.has(key) && !equalValue(base.get(key), target.get(key)))
      .sort(),
    removed: [...base.keys()].filter(key => !target.has(key)).sort()
  }
}

export function diffRevisions(
  base: ComparableRevision,
  target: ComparableRevision
): RevisionDiff {
  return {
    work: { changed: !equalValue(base.work, target.work) },
    factions: collectionDiff(base.factions, target.factions),
    characters: collectionDiff(base.characters, target.characters),
    relationships: collectionDiff(base.relationships, target.relationships),
    sources: collectionDiff(base.sources, target.sources),
    evidence: collectionDiff(base.evidence, target.evidence),
    layouts: {
      factionChanged: !equalValue(base.layouts.faction, target.layouts.faction),
      freeChanged: !equalValue(base.layouts.free, target.layouts.free)
    }
  }
}
