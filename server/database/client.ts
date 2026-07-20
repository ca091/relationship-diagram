import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import * as schema from './schema'

export type Database = PostgresJsDatabase<typeof schema>

export interface DatabaseHandle {
  db: Database
  close: () => Promise<void>
}

export function createDatabase(databaseUrl: string): DatabaseHandle {
  const client = postgres(databaseUrl)

  return {
    db: drizzle(client, { schema }),
    close: async () => {
      await client.end()
    }
  }
}

let applicationDatabase: DatabaseHandle | undefined

export function getDatabase(): Database {
  if (!applicationDatabase) {
    const databaseUrl = process.env.DATABASE_URL
    if (!databaseUrl) {
      throw new Error('DATABASE_URL is required to access the database')
    }
    applicationDatabase = createDatabase(databaseUrl)
  }

  return applicationDatabase.db
}

export async function closeDatabase(): Promise<void> {
  if (!applicationDatabase) return

  await applicationDatabase.close()
  applicationDatabase = undefined
}
