import postgres from 'postgres'

export const e2eFixtureIds = {
  work: '00000000-0000-4000-8000-00000000e201',
  revision: '00000000-0000-4000-8000-00000000e202'
} as const

export function resolveTestDatabaseUrl(): string {
  const databaseUrl = process.env.TEST_DATABASE_URL
    ?? 'postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test'
  const parsed = new URL(databaseUrl)

  if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
    throw new Error('E2E requires a loopback PostgreSQL host')
  }
  if (parsed.pathname !== '/relationship_diagram_test') {
    throw new Error('E2E refuses to use a database other than relationship_diagram_test')
  }

  return databaseUrl
}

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
