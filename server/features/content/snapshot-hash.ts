import { createHash } from 'node:crypto'

import type { WorkSnapshotInput } from '../../../app/features/graph/work-snapshot.schema'

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`

  const entries = Object.entries(value)
    .filter(([, child]) => child !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
  return `{${entries.map(([key, child]) => `${JSON.stringify(key)}:${canonicalJson(child)}`).join(',')}}`
}

export function hashSnapshot(snapshot: WorkSnapshotInput): string {
  return createHash('sha256').update(canonicalJson(snapshot)).digest('hex')
}
