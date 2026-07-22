import { workGraphSchema } from '../../app/features/graph/graph.schema'
import { workSnapshotInputSchema } from '../../app/features/graph/work-snapshot.schema'

export const fictionalSnapshot = workSnapshotInputSchema.parse({
  schemaVersion: 1,
  work: {
    slug: 'the-signal',
    title: 'The Signal',
    unitType: 'episode',
    totalUnits: 4
  },
  factions: [
    { key: 'wardens', name: 'Wardens', description: 'Keepers of the city gates.', order: 1 },
    { key: 'freefolk', name: 'Freefolk', description: 'Independent travelers.', order: 2 }
  ],
  characters: [
    {
      key: 'aria',
      name: 'Aria Venn',
      aliases: ['The Scout'],
      summary: 'A Warden scout following a strange signal.',
      factionKey: 'wardens',
      importance: 3,
      introducedAt: 1,
      revealedAt: 1
    },
    {
      key: 'borin',
      name: 'Borin Hale',
      aliases: [],
      summary: 'A Freefolk guide who aids Aria.',
      factionKey: 'freefolk',
      importance: 2,
      introducedAt: 2,
      revealedAt: 2
    },
    {
      key: 'cato',
      name: 'Cato Rusk',
      aliases: ['The Voice'],
      summary: 'The person behind the signal.',
      importance: 3,
      introducedAt: 3,
      revealedAt: 3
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
      revealedAt: 2
    },
    {
      key: 'aria:enemy:cato',
      sourceKey: 'aria',
      targetKey: 'cato',
      type: 'enemy',
      label: 'Former adversaries',
      directed: true,
      strength: 3,
      activeFrom: 3,
      activeTo: 3,
      revealedAt: 3
    }
  ],
  sources: [
    {
      key: 'source-archive',
      url: 'https://example.test/signal-archive',
      title: 'The Signal archive',
      retrievedAt: '2026-07-22T00:00:00.000Z',
      excerpt: 'Aria follows the signal and begins working with Borin.'
    }
  ],
  evidence: [
    { targetKind: 'character', targetKey: 'aria', sourceKey: 'source-archive' },
    { targetKind: 'relationship', targetKey: 'aria:friend:borin', sourceKey: 'source-archive' }
  ],
  layouts: {
    faction: {
      positions: {
        aria: { x: 20, y: 30 },
        borin: { x: 120, y: 30 },
        cato: { x: 220, y: 30 }
      }
    },
    free: {
      positions: {
        aria: { x: 120, y: 130 },
        borin: { x: 220, y: 130 },
        cato: { x: 320, y: 130 }
      }
    }
  }
})

export const fictionalWork = workGraphSchema.parse({
  schemaVersion: 2,
  work: {
    id: 'work-the-signal',
    ...fictionalSnapshot.work
  },
  revision: { id: 'revision-1', version: 1 },
  factions: fictionalSnapshot.factions,
  characters: fictionalSnapshot.characters,
  relationships: fictionalSnapshot.relationships,
  layouts: fictionalSnapshot.layouts
})
