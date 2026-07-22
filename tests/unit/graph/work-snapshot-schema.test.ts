import { describe, expect, it } from 'vitest'

import {
  parseWorkSnapshotJson,
  workSnapshotInputSchema
} from '../../../app/features/graph/work-snapshot.schema'

function validSnapshot() {
  return {
    schemaVersion: 1,
    work: {
      slug: 'the-signal',
      title: 'The Signal',
      originalTitle: 'The Signal Archive',
      description: 'A short fictional work used to verify graph data.',
      year: 2026,
      coverUrl: 'https://example.test/cover.jpg',
      unitType: 'episode',
      totalUnits: 4
    },
    factions: [
      { key: 'wardens', name: 'Wardens', description: 'Keepers of the city gates.', order: 1 }
    ],
    characters: [
      {
        key: 'aria',
        name: 'Aria Venn',
        aliases: ['The Scout'],
        summary: 'A scout following a strange signal.',
        factionKey: 'wardens',
        importance: 3,
        introducedAt: 1,
        revealedAt: 1
      },
      {
        key: 'borin',
        name: 'Borin Hale',
        aliases: [],
        summary: 'A guide who aids Aria.',
        importance: 2,
        introducedAt: 2,
        revealedAt: 2
      }
    ],
    relationships: [
      {
        key: 'aria:friend:borin',
        sourceKey: 'aria',
        targetKey: 'borin',
        type: 'friend',
        label: 'Trusted allies',
        directed: false,
        strength: 2,
        activeFrom: 2,
        revealedAt: 2,
        summary: 'They cooperate after the second episode.'
      }
    ],
    sources: [
      {
        key: 'source-archive',
        url: 'https://example.test/archive',
        title: 'Signal archive',
        retrievedAt: '2026-07-22T00:00:00.000Z',
        excerpt: 'Aria and Borin begin working together.'
      }
    ],
    evidence: [
      { targetKind: 'character', targetKey: 'aria', sourceKey: 'source-archive' },
      { targetKind: 'relationship', targetKey: 'aria:friend:borin', sourceKey: 'source-archive' }
    ]
  }
}

describe('workSnapshotInputSchema', () => {
  it('accepts a complete graph snapshot without saved layouts', () => {
    const parsed = workSnapshotInputSchema.parse(validSnapshot())

    expect(parsed.layouts).toEqual({})
    expect(parsed.sources[0]?.key).toBe('source-archive')
    expect(parsed.sources[0]?.retrievedAt).toBe('2026-07-22T00:00:00.000Z')
  })

  it.each([
    ['unknown faction', (input: ReturnType<typeof validSnapshot>) => {
      input.characters[0]!.factionKey = 'missing'
    }],
    ['unknown relationship endpoint', (input: ReturnType<typeof validSnapshot>) => {
      input.relationships[0]!.sourceKey = 'missing'
    }],
    ['unknown evidence target', (input: ReturnType<typeof validSnapshot>) => {
      input.evidence[0]!.targetKey = 'missing'
    }],
    ['unknown evidence source', (input: ReturnType<typeof validSnapshot>) => {
      input.evidence[0]!.sourceKey = 'missing'
    }]
  ])('rejects %s references', (_label, mutate) => {
    const input = validSnapshot()
    mutate(input)

    expect(workSnapshotInputSchema.safeParse(input).success).toBe(false)
  })

  it.each([
    ['faction', (input: ReturnType<typeof validSnapshot>) => input.factions.push({ ...input.factions[0]! })],
    ['character', (input: ReturnType<typeof validSnapshot>) => input.characters.push({ ...input.characters[0]! })],
    ['relationship', (input: ReturnType<typeof validSnapshot>) => input.relationships.push({ ...input.relationships[0]! })],
    ['source', (input: ReturnType<typeof validSnapshot>) => input.sources.push({ ...input.sources[0]! })]
  ])('rejects duplicate %s keys', (_label, mutate) => {
    const input = validSnapshot()
    mutate(input)

    expect(workSnapshotInputSchema.safeParse(input).success).toBe(false)
  })

  it('rejects HTML-like text and unsafe source URLs', () => {
    const html = validSnapshot()
    html.characters[0]!.summary = '<strong>unsafe</strong>'
    expect(workSnapshotInputSchema.safeParse(html).success).toBe(false)

    for (const url of ['ftp://example.test/source', 'https://user:secret@example.test/source']) {
      const unsafeUrl = validSnapshot()
      unsafeUrl.sources[0]!.url = url
      expect(workSnapshotInputSchema.safeParse(unsafeUrl).success).toBe(false)
    }
  })

  it('rejects progress values outside the work and reversed active ranges', () => {
    const characterOverflow = validSnapshot()
    characterOverflow.characters[0]!.revealedAt = 5
    expect(workSnapshotInputSchema.safeParse(characterOverflow).success).toBe(false)

    const relationshipOverflow = validSnapshot()
    relationshipOverflow.relationships[0]!.activeFrom = 5
    expect(workSnapshotInputSchema.safeParse(relationshipOverflow).success).toBe(false)

    const reversed = validSnapshot()
    Object.assign(reversed.relationships[0]!, { activeFrom: 3, activeTo: 2 })
    expect(workSnapshotInputSchema.safeParse(reversed).success).toBe(false)
  })

  it('rejects saved layout positions for unknown characters', () => {
    const input = {
      ...validSnapshot(),
      layouts: { free: { positions: { missing: { x: 1, y: 2 } } } }
    }

    expect(workSnapshotInputSchema.safeParse(input).success).toBe(false)
  })
})

describe('parseWorkSnapshotJson', () => {
  it('rejects oversized and overly deep JSON before domain parsing', () => {
    const oversized = JSON.stringify({ value: 'x'.repeat(1024 * 1024) })
    expect(() => parseWorkSnapshotJson(oversized)).toThrow(/1 MiB/)

    let deep: unknown = 'leaf'
    for (let index = 0; index < 21; index += 1) deep = { child: deep }
    expect(() => parseWorkSnapshotJson(JSON.stringify(deep))).toThrow(/depth 20/)
  })

  it('returns a normalized validated snapshot', () => {
    expect(parseWorkSnapshotJson(JSON.stringify(validSnapshot())).layouts).toEqual({})
  })
})
