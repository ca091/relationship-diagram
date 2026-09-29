import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { createE2EDatabase, e2eReadingDirectory, removeE2EFixture } from './test-database'

export default async function globalTeardown() {
  const sql = createE2EDatabase()
  try {
    await removeE2EFixture(sql)
    await rm(join(e2eReadingDirectory, 'e2e-public-graph.zip'), { force: true })
  } finally {
    await sql.end()
  }
}
