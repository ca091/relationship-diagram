import { closeDatabase } from '../../server/database/client'
import {
  createE2EDatabase,
  e2eAdministrator,
  e2eFixtureIds,
  removeE2EFixture
} from './test-database'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const ids = {
  factionSignal: '00000000-0000-4000-8000-00000000e203',
  factionArchive: '00000000-0000-4000-8000-00000000e204',
  characterLin: '00000000-0000-4000-8000-00000000e211',
  characterZhou: '00000000-0000-4000-8000-00000000e212',
  characterQiao: '00000000-0000-4000-8000-00000000e213',
  relationshipSignal: '00000000-0000-4000-8000-00000000e221',
  relationshipHidden: '00000000-0000-4000-8000-00000000e222',
  layoutFaction: '00000000-0000-4000-8000-00000000e231',
  layoutFree: '00000000-0000-4000-8000-00000000e232'
} as const

export default async function globalSetup() {
  const sql = createE2EDatabase()

  try {
    await sql`delete from rate_limit_buckets`
    await removeE2EFixture(sql)
    await sql.begin(async (transaction) => {
      await transaction`
        insert into works (id, slug, title, unit_type, total_units)
        values (
          ${e2eFixtureIds.work},
          'e2e-public-graph',
          'E2E 星图档案',
          'episode',
          4
        )
      `
      await transaction`
        insert into work_revisions (
          id, work_id, version, status, slug, title, unit_type, total_units, published_at
        )
        values (
          ${e2eFixtureIds.revision}, ${e2eFixtureIds.work}, 1, 'published',
          'e2e-public-graph', 'E2E 星图档案', 'episode', 4, now()
        )
      `
      await transaction`
        insert into factions (id, revision_id, stable_key, name, description, sort_order)
        values
          (${ids.factionSignal}, ${e2eFixtureIds.revision}, 'signal-team', '信号小组', '追查城市异常信号的小组。', 1),
          (${ids.factionArchive}, ${e2eFixtureIds.revision}, 'archive', '旧档案馆', '保存失落通信记录的机构。', 2)
      `
      await transaction`
        insert into characters (
          id, revision_id, stable_key, name, aliases, summary, faction_key,
          importance, introduced_at, revealed_at, sort_order
        )
        values
          (
            ${ids.characterLin}, ${e2eFixtureIds.revision}, 'lin-che', '林澈',
            ${transaction.json(['巡查员'])}, '在城南追踪失真广播的巡查员。', 'signal-team',
            3, 1, 1, 1
          ),
          (
            ${ids.characterZhou}, ${e2eFixtureIds.revision}, 'zhou-yan', '周砚',
            ${transaction.json([])}, '熟悉旧通信线路的档案管理员。', 'archive',
            2, 2, 2, 2
          ),
          (
            ${ids.characterQiao}, ${e2eFixtureIds.revision}, 'qiao-yu', '乔屿',
            ${transaction.json(['播音人'])}, '隐藏在最后一次广播后的关键人物。', null,
            3, 4, 4, 3
          )
      `
      await transaction`
        insert into relationships (
          id, revision_id, stable_key, source_key, target_key, type, label,
          directed, strength, active_from, active_to, revealed_at, summary, sort_order
        )
        values
          (
            ${ids.relationshipSignal}, ${e2eFixtureIds.revision},
            'lin-che:friend:zhou-yan', 'lin-che', 'zhou-yan', 'friend', '共同追查信号',
            false, 2, 2, null, 2, '两人从不同记录中锁定同一段失真广播。', 1
          ),
          (
            ${ids.relationshipHidden}, ${e2eFixtureIds.revision},
            'lin-che:enemy:qiao-yu', 'lin-che', 'qiao-yu', 'enemy', '广播背后的对立',
            true, 3, 4, null, 4, '完整模式才可见的后续关系。', 2
          )
      `
      await transaction`
        insert into graph_layouts (id, revision_id, mode, positions)
        values
          (
            ${ids.layoutFaction},
            ${e2eFixtureIds.revision},
            'faction',
            ${transaction.json({
              'lin-che': { x: 80, y: 120 },
              'zhou-yan': { x: 320, y: 120 },
              'qiao-yu': { x: 200, y: 320 }
            })}
          ),
          (
            ${ids.layoutFree},
            ${e2eFixtureIds.revision},
            'free',
            ${transaction.json({
              'lin-che': { x: 140, y: 180 },
              'zhou-yan': { x: 380, y: 180 },
              'qiao-yu': { x: 260, y: 380 }
            })}
          )
      `
      await transaction`
        update works
        set current_published_revision_id = ${e2eFixtureIds.revision}, updated_at = now()
        where id = ${e2eFixtureIds.work}
      `
    })

    process.env.DATABASE_URL = resolveTestDatabaseUrl()
    process.env.BETTER_AUTH_SECRET = 'e2e-only-better-auth-secret-at-least-32-characters'
    process.env.BETTER_AUTH_URL = 'http://127.0.0.1:4173'
    process.env.ADMIN_BOOTSTRAP_PASSWORD = e2eAdministrator.password
    const { bootstrapAdministrator } = await import('../../scripts/create-admin')
    await bootstrapAdministrator({
      email: e2eAdministrator.email,
      name: 'E2E Administrator'
    })
  } finally {
    delete process.env.ADMIN_BOOTSTRAP_PASSWORD
    await closeDatabase()
    await sql.end()
  }
}
