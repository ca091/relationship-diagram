import { describe, expect, it } from 'vitest'

import { canonicalJson, hashSnapshot } from '../../../server/features/content/snapshot-hash'
import { fictionalSnapshot } from '../../fixtures/fictional-work'

describe('snapshot hashing', () => {
  it('sorts object keys recursively', () => {
    expect(canonicalJson({ z: { b: 2, a: 1 }, a: true }))
      .toBe(canonicalJson({ a: true, z: { a: 1, b: 2 } }))
  })

  it('preserves array order as display semantics', () => {
    const reversed = {
      ...fictionalSnapshot,
      characters: [...fictionalSnapshot.characters].reverse()
    }

    expect(hashSnapshot(fictionalSnapshot)).not.toBe(hashSnapshot(reversed))
    expect(hashSnapshot(fictionalSnapshot)).toMatch(/^[a-f0-9]{64}$/)
  })
})
