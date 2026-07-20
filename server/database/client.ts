import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import * as schema from './schema'

export type Database = PostgresJsDatabase<typeof schema>

export interface DatabaseHandle {
  db: Database
  close: () => Promise<void>
}

export interface DatabaseEnvironment {
  [key: string]: string | undefined
  VERCEL?: string
  DATABASE_POOL_MAX?: string
  DATABASE_IDLE_TIMEOUT_SECONDS?: string
}

export interface DatabaseConnectionOptions {
  max: number
  idle_timeout: number
  connect_timeout: number
}

const positiveInteger = (value: string | undefined): number | undefined => {
  if (value === undefined) return undefined

  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

export function resolveDatabaseOptions(
  environment: DatabaseEnvironment
): DatabaseConnectionOptions {
  return {
    max: positiveInteger(environment.DATABASE_POOL_MAX) ?? (environment.VERCEL ? 1 : 5),
    idle_timeout: positiveInteger(environment.DATABASE_IDLE_TIMEOUT_SECONDS) ?? 20,
    connect_timeout: 10
  }
}

export function createDatabase(
  databaseUrl: string,
  environment: DatabaseEnvironment = process.env
): DatabaseHandle {
  const client = postgres(databaseUrl, resolveDatabaseOptions(environment))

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

  const database = applicationDatabase
  applicationDatabase = undefined
  await database.close()
}
