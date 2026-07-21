import { describe, expect, it } from 'vitest'

import {
  hashImportSnapshot,
  normalizeImportSnapshot
} from '../../../server/features/import/import-normalizer'
import { importSnapshotSchema } from '../../../server/features/import/import.schema'
import { validAdminImport } from '../../fixtures/admin-import'

describe('import normalization', () => {
  it('deduplicates aliases, canonicalizes sources and sorts collections', () => {
    const parsed = importSnapshotSchema.parse({
      ...validAdminImport,
      characters: [...validAdminImport.characters].reverse()
    })
    const normalized = normalizeImportSnapshot(parsed)

    expect(normalized.characters.map(character => character.key)).toEqual(['aria', 'borin'])
    expect(normalized.characters[0]?.aliases).toEqual(['The Scout'])
    expect(normalized.sources[0]).toMatchObject({
      url: 'https://example.test/guide?a=1&b=2',
      domain: 'example.test'
    })
  })

  it('hashes semantically equal normalized snapshots identically', () => {
    const first = normalizeImportSnapshot(importSnapshotSchema.parse(validAdminImport))
    const second = normalizeImportSnapshot(importSnapshotSchema.parse({
      ...validAdminImport,
      characters: [...validAdminImport.characters].reverse()
    }))

    expect(hashImportSnapshot(first)).toMatch(/^[a-f0-9]{64}$/)
    expect(hashImportSnapshot(first)).toBe(hashImportSnapshot(second))
  })
})
