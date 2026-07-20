export const DEFAULT_TEST_DATABASE_URL
  = 'postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test'

export function resolveTestDatabaseUrl(databaseUrl = process.env.TEST_DATABASE_URL): string {
  const candidate = databaseUrl ?? DEFAULT_TEST_DATABASE_URL
  let parsed: URL

  try {
    parsed = new URL(candidate)
  } catch {
    throw new Error('Test database URL must be a valid PostgreSQL URL')
  }

  const isPostgres = parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:'
  const isLoopback = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(parsed.hostname)
  const isDedicatedDatabase = parsed.pathname === '/relationship_diagram_test'

  if (!isPostgres || !isLoopback || !isDedicatedDatabase) {
    throw new Error('Test database must be the loopback relationship_diagram_test database')
  }

  return candidate
}
