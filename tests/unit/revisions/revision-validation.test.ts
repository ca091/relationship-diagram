import { describe, expect, it } from 'vitest'

import {
  validateRevisionData,
  type RevisionValidationData
} from '../../../server/features/revisions/revision-validation'

function validRevision(): RevisionValidationData {
  return {
    work: { totalUnits: 4 },
    factions: [{
      stableKey: 'wardens',
      origin: 'manual',
      reviewStatus: 'confirmed'
    }],
    characters: [
      {
        stableKey: 'aria',
        factionKey: 'wardens',
        introducedAt: 1,
        revealedAt: 1,
        origin: 'manual',
        reviewStatus: 'confirmed'
      },
      {
        stableKey: 'borin',
        introducedAt: 2,
        revealedAt: 2,
        origin: 'manual',
        reviewStatus: 'confirmed'
      }
    ],
    relationships: [{
      stableKey: 'aria:friend:borin',
      sourceKey: 'aria',
      targetKey: 'borin',
      activeFrom: 2,
      activeTo: undefined,
      revealedAt: 2,
      origin: 'manual',
      reviewStatus: 'confirmed'
    }],
    sources: [{ stableKey: 'guide' }],
    evidence: [{
      stableKey: 'relationship:aria:friend:borin:guide',
      targetKind: 'relationship',
      targetKey: 'aria:friend:borin',
      sourceKey: 'guide'
    }],
    layouts: {
      faction: { positions: { aria: { x: 0, y: 0 }, borin: { x: 1, y: 1 } } },
      free: { positions: { aria: { x: 2, y: 2 }, borin: { x: 3, y: 3 } } }
    }
  }
}

describe('validateRevisionData', () => {
  it('accepts a complete manually reviewed revision', () => {
    expect(validateRevisionData(validRevision())).toEqual([])
  })

  it('warns when a manual relationship has no evidence', () => {
    const revision = { ...validRevision(), evidence: [] }

    expect(validateRevisionData(revision)).toContainEqual({
      id: 'relationship.missing_evidence:relationship:aria:friend:borin',
      code: 'relationship.missing_evidence',
      severity: 'warning',
      entityKind: 'relationship',
      entityKey: 'aria:friend:borin',
      path: ['relationships', 'aria:friend:borin'],
      message: '人工关系尚未关联来源'
    })
  })

  it('blocks unreviewed or unsupported AI content', () => {
    const base = validRevision()
    const revision: RevisionValidationData = {
      ...base,
      characters: [{
        ...base.characters[0]!,
        origin: 'ai',
        reviewStatus: 'needs_review'
      }, ...base.characters.slice(1)]
    }

    expect(validateRevisionData(revision)).toEqual(expect.arrayContaining([
      expect.objectContaining({
        code: 'character.ai_needs_review',
        severity: 'blocking',
        entityKey: 'aria'
      }),
      expect.objectContaining({
        code: 'character.ai_missing_evidence',
        severity: 'blocking',
        entityKey: 'aria'
      })
    ]))
  })

  it('returns graph and dual-layout blockers in one pass', () => {
    const base = validRevision()
    const revision: RevisionValidationData = {
      ...base,
      characters: [{
        ...base.characters[0]!,
        introducedAt: 5,
        factionKey: 'missing-faction'
      }, ...base.characters.slice(1)],
      relationships: [{
        ...base.relationships[0]!,
        targetKey: 'missing-person',
        activeFrom: 3,
        activeTo: 2
      }],
      layouts: {
        ...base.layouts,
        free: {
          positions: { aria: { x: 2, y: 2 }, ghost: { x: 3, y: 3 } }
        }
      }
    }

    const codes = validateRevisionData(revision).map(issue => issue.code)
    expect(codes).toEqual(expect.arrayContaining([
      'character.unknown_faction',
      'character.timeline_out_of_range',
      'relationship.unknown_target',
      'relationship.invalid_active_range',
      'layout.missing_character',
      'layout.unknown_character'
    ]))
  })
})
