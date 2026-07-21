export const validAdminImport = {
  schemaVersion: 1,
  work: {
    slug: 'the-signal-admin-import',
    title: 'The Signal',
    originalTitle: 'Signal Archive',
    description: 'A fictional work used for administrator import tests.',
    year: 2026,
    coverUrl: 'https://example.test/the-signal.jpg',
    unitType: 'episode',
    totalUnits: 4
  },
  factions: [
    {
      key: 'wardens',
      name: 'Wardens',
      description: 'Keepers of the city gates.',
      order: 1
    }
  ],
  characters: [
    {
      key: 'aria',
      name: 'Aria Venn',
      aliases: ['The Scout', 'The Scout'],
      summary: 'A Warden scout following a strange signal.',
      factionKey: 'wardens',
      importance: 3,
      introducedAt: 1,
      revealedAt: 1,
      order: 1
    },
    {
      key: 'borin',
      name: 'Borin Hale',
      aliases: [],
      summary: 'A guide who aids Aria.',
      importance: 2,
      introducedAt: 2,
      revealedAt: 2,
      order: 2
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
      order: 1
    }
  ],
  sources: [
    {
      key: 'official-guide',
      url: 'https://EXAMPLE.test:443/guide?b=2&a=1',
      title: 'Official Guide',
      retrievedAt: '2026-07-21T00:00:00.000Z',
      excerpt: 'Aria and Borin become trusted allies.'
    }
  ],
  evidence: [
    {
      targetKind: 'relationship',
      targetKey: 'aria:friend:borin',
      sourceKey: 'official-guide'
    }
  ],
  layouts: {
    faction: {
      positions: {
        aria: { x: 20, y: 30 },
        borin: { x: 120, y: 30 }
      }
    },
    free: {
      positions: {
        aria: { x: 120, y: 130 },
        borin: { x: 220, y: 130 }
      }
    }
  }
} as const
