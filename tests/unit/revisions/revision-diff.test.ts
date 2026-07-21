import { describe, expect, it } from 'vitest'

import { diffRevisions } from '../../../server/features/revisions/revision-diff'

const base = {
  work: { title: 'The Signal', slug: 'the-signal' },
  factions: [{ stableKey: 'wardens', name: 'Wardens' }],
  characters: [
    { stableKey: 'aria', name: 'Aria' },
    { stableKey: 'old-person', name: 'Old Person' }
  ],
  relationships: [{ stableKey: 'old-edge', label: 'Old edge' }],
  sources: [{ stableKey: 'guide', title: 'Guide' }],
  evidence: [{ stableKey: 'relationship:old-edge:guide', sourceKey: 'guide' }],
  layouts: {
    faction: { positions: { aria: { x: 0, y: 0 } } },
    free: { positions: { aria: { x: 10, y: 10 } } }
  }
}

describe('diffRevisions', () => {
  it('returns deterministic stable-key collection changes', () => {
    const target = {
      ...base,
      characters: [
        { stableKey: 'new-person', name: 'New Person' },
        { stableKey: 'aria', name: 'Aria Updated' }
      ],
      relationships: [{ stableKey: 'aria:friend:new-person', label: 'Friends' }],
      evidence: [],
      layouts: {
        faction: base.layouts.faction,
        free: { positions: { aria: { x: 99, y: 99 } } }
      }
    }

    expect(diffRevisions(base, target)).toEqual({
      work: { changed: false },
      factions: { added: [], updated: [], removed: [] },
      characters: {
        added: ['new-person'],
        updated: ['aria'],
        removed: ['old-person']
      },
      relationships: {
        added: ['aria:friend:new-person'],
        updated: [],
        removed: ['old-edge']
      },
      sources: { added: [], updated: [], removed: [] },
      evidence: {
        added: [],
        updated: [],
        removed: ['relationship:old-edge:guide']
      },
      layouts: { factionChanged: false, freeChanged: true }
    })
  })

  it('ignores object property insertion order', () => {
    expect(diffRevisions(base, {
      ...base,
      work: { slug: 'the-signal', title: 'The Signal' }
    }).work.changed).toBe(false)
  })
})
