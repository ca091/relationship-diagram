import { createE2EDatabase, removeE2EFixture } from './test-database'

export default async function globalTeardown() {
  const sql = createE2EDatabase()
  try {
    await removeE2EFixture(sql)
  } finally {
    await sql.end()
  }
}
