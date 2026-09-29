import postgres from 'postgres'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { resolveTestDatabaseUrl } from '../setup/test-database'

export const e2eFixtureIds = {
  work: '00000000-0000-4000-8000-00000000e201',
  snapshot: '00000000-0000-4000-8000-00000000e202'
} as const

export const e2eMutationSlug = 'the-signal'
export const e2eReadingDirectory = join(tmpdir(), 'relationship-diagram-reading-e2e')

export function createE2EDatabase() {
  return postgres(resolveTestDatabaseUrl(), { max: 1, idle_timeout: 5 })
}

export async function removeE2EFixture(sql: ReturnType<typeof postgres>): Promise<void> {
  await sql`
    delete from works
    where id = ${e2eFixtureIds.work}
       or slug = ${e2eMutationSlug}
  `
}
