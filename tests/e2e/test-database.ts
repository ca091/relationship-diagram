import postgres from 'postgres'

import { resolveTestDatabaseUrl } from '../setup/test-database'

export const e2eFixtureIds = {
  work: '00000000-0000-4000-8000-00000000e201',
  revision: '00000000-0000-4000-8000-00000000e202'
} as const

export function createE2EDatabase() {
  return postgres(resolveTestDatabaseUrl(), { max: 1, idle_timeout: 5 })
}

export async function removeE2EFixture(sql: ReturnType<typeof postgres>): Promise<void> {
  await sql.begin(async (transaction) => {
    await transaction`
      update works
      set current_published_revision_id = null
      where id = ${e2eFixtureIds.work}
    `
    await transaction`delete from works where id = ${e2eFixtureIds.work}`
  })
}
