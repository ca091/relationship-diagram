import { workSnapshotInputSchema } from '../../app/features/graph/work-snapshot.schema'
import { hashSnapshot } from '../../server/features/content/snapshot-hash'
import {
  createE2EDatabase,
  e2eFixtureIds,
  removeE2EFixture
} from './test-database'

const publicSnapshot = workSnapshotInputSchema.parse({
  schemaVersion: 1,
  work: {
    slug: 'e2e-public-graph',
    title: 'E2E 星图档案',
    unitType: 'episode',
    totalUnits: 4
  },
  factions: [
    { key: 'signal-team', name: '信号小组', description: '追查城市异常信号的小组。', order: 1 },
    { key: 'archive', name: '旧档案馆', description: '保存失落通信记录的机构。', order: 2 }
  ],
  characters: [
    {
      key: 'lin-che', name: '林澈', aliases: ['巡查员'],
      summary: '在城南追踪失真广播的巡查员。', factionKey: 'signal-team',
      importance: 3, introducedAt: 1, revealedAt: 1
    },
    {
      key: 'zhou-yan', name: '周砚', aliases: [],
      summary: '熟悉旧通信线路的档案管理员。', factionKey: 'archive',
      importance: 2, introducedAt: 2, revealedAt: 2
    },
    {
      key: 'qiao-yu', name: '乔屿', aliases: ['播音人'],
      summary: '隐藏在最后一次广播后的关键人物。',
      importance: 3, introducedAt: 4, revealedAt: 4
    }
  ],
  relationships: [
    {
      key: 'lin-che:friend:zhou-yan', sourceKey: 'lin-che', targetKey: 'zhou-yan',
      type: 'friend', label: '共同追查信号', directed: false, strength: 2,
      activeFrom: 2, revealedAt: 2, summary: '两人从不同记录中锁定同一段失真广播。'
    },
    {
      key: 'lin-che:enemy:qiao-yu', sourceKey: 'lin-che', targetKey: 'qiao-yu',
      type: 'enemy', label: '广播背后的对立', directed: true, strength: 3,
      activeFrom: 4, revealedAt: 4, summary: '完整模式才可见的后续关系。'
    }
  ],
  sources: [],
  evidence: [],
  layouts: {
    faction: {
      positions: {
        'lin-che': { x: 80, y: 120 },
        'zhou-yan': { x: 320, y: 120 },
        'qiao-yu': { x: 200, y: 320 }
      }
    },
    free: {
      positions: {
        'lin-che': { x: 140, y: 180 },
        'zhou-yan': { x: 380, y: 180 },
        'qiao-yu': { x: 260, y: 380 }
      }
    }
  }
})

export default async function globalSetup() {
  const sql = createE2EDatabase()

  try {
    await removeE2EFixture(sql)
    await sql.begin(async (transaction) => {
      await transaction`
        insert into works (id, slug, title, unit_type, total_units)
        values (
          ${e2eFixtureIds.work},
          ${publicSnapshot.work.slug},
          ${publicSnapshot.work.title},
          ${publicSnapshot.work.unitType},
          ${publicSnapshot.work.totalUnits}
        )
      `
      await transaction`
        insert into work_snapshots (
          id, work_id, version, schema_version, payload, content_hash
        )
        values (
          ${e2eFixtureIds.snapshot},
          ${e2eFixtureIds.work},
          1,
          1,
          ${transaction.json(publicSnapshot)},
          ${hashSnapshot(publicSnapshot)}
        )
      `
      await transaction`
        update works
        set current_snapshot_id = ${e2eFixtureIds.snapshot}, updated_at = now()
        where id = ${e2eFixtureIds.work}
      `
    })
  } finally {
    await sql.end()
  }
}
