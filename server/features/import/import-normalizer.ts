import { createHash } from 'node:crypto'

import type { ImportSnapshot } from './import.schema'

function compareOrdered(
  left: { order: number, key: string },
  right: { order: number, key: string }
): number {
  return left.order - right.order || left.key.localeCompare(right.key)
}

function canonicalSourceUrl(value: string): { url: string, domain: string } {
  const url = new URL(value)
  url.searchParams.sort()
  url.hash = ''
  return { url: url.toString(), domain: url.hostname.toLowerCase() }
}

export function normalizeImportSnapshot(snapshot: ImportSnapshot) {
  return {
    ...snapshot,
    factions: [...snapshot.factions].sort(compareOrdered),
    characters: [...snapshot.characters]
      .map(character => ({
        ...character,
        aliases: [...new Set(character.aliases)].sort((left, right) => left.localeCompare(right))
      }))
      .sort(compareOrdered),
    relationships: [...snapshot.relationships].sort(compareOrdered),
    sources: [...snapshot.sources]
      .map(source => ({ ...source, ...canonicalSourceUrl(source.url) }))
      .sort((left, right) => left.key.localeCompare(right.key)),
    evidence: [...snapshot.evidence].sort((left, right) => (
      `${left.targetKind}:${left.targetKey}:${left.sourceKey}`
        .localeCompare(`${right.targetKind}:${right.targetKey}:${right.sourceKey}`)
    )),
    layouts: {
      faction: { positions: sortPositionKeys(snapshot.layouts.faction.positions) },
      free: { positions: sortPositionKeys(snapshot.layouts.free.positions) }
    }
  }
}

function sortPositionKeys(positions: Record<string, { x: number, y: number }>) {
  return Object.fromEntries(Object.entries(positions).sort(([left], [right]) => left.localeCompare(right)))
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

export function hashImportSnapshot(snapshot: NormalizedImportSnapshot): string {
  return createHash('sha256')
    .update(JSON.stringify(canonicalize(snapshot)))
    .digest('hex')
}

export type NormalizedImportSnapshot = ReturnType<typeof normalizeImportSnapshot>
