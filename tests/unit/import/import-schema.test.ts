import { describe, expect, it } from 'vitest'

import {
  IMPORT_MAX_BYTES,
  importSnapshotSchema,
  parseImportJson
} from '../../../server/features/import/import.schema'
import { validAdminImport } from '../../fixtures/admin-import'

describe('import snapshot schema', () => {
  it('accepts the complete bounded target snapshot', () => {
    expect(importSnapshotSchema.safeParse(validAdminImport).success).toBe(true)
  })

  it('rejects oversized raw JSON before parsing', () => {
    expect(() => parseImportJson(`{"padding":"${'x'.repeat(IMPORT_MAX_BYTES)}"}`))
      .toThrow(/1 MiB/)
  })

  it('rejects collection limits', () => {
    const manyCharacters = Array.from({ length: 201 }, (_, index) => ({
      ...validAdminImport.characters[0],
      key: `person-${index}`
    }))

    expect(importSnapshotSchema.safeParse({
      ...validAdminImport,
      characters: manyCharacters
    }).success).toBe(false)
  })

  it('rejects HTML-like plain text and duplicate stable keys', () => {
    expect(importSnapshotSchema.safeParse({
      ...validAdminImport,
      work: { ...validAdminImport.work, description: '<script>alert(1)</script>' }
    }).success).toBe(false)
    expect(importSnapshotSchema.safeParse({
      ...validAdminImport,
      characters: [validAdminImport.characters[0], validAdminImport.characters[0]]
    }).success).toBe(false)
  })

  it('rejects dangling graph, evidence and layout references', () => {
    expect(importSnapshotSchema.safeParse({
      ...validAdminImport,
      relationships: [{
        ...validAdminImport.relationships[0],
        targetKey: 'missing-person'
      }]
    }).success).toBe(false)
    expect(importSnapshotSchema.safeParse({
      ...validAdminImport,
      evidence: [{
        ...validAdminImport.evidence[0],
        sourceKey: 'missing-source'
      }]
    }).success).toBe(false)
    expect(importSnapshotSchema.safeParse({
      ...validAdminImport,
      layouts: {
        ...validAdminImport.layouts,
        free: {
          positions: {
            ...validAdminImport.layouts.free.positions,
            ghost: { x: 1, y: 2 }
          }
        }
      }
    }).success).toBe(false)
  })
})
