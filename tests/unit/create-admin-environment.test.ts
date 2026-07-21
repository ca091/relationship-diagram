// @vitest-environment node

import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { loadAdminEnvironment } from '../../scripts/create-admin'

const originalDatabaseUrl = process.env.DATABASE_URL
const originalPassword = process.env.ADMIN_BOOTSTRAP_PASSWORD

afterEach(() => {
  if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL
  else process.env.DATABASE_URL = originalDatabaseUrl

  if (originalPassword === undefined) delete process.env.ADMIN_BOOTSTRAP_PASSWORD
  else process.env.ADMIN_BOOTSTRAP_PASSWORD = originalPassword
})

describe('administrator CLI environment', () => {
  it('loads missing values from an env file without replacing explicit values', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'relationship-admin-env-'))
    const envFile = join(directory, '.env')
    await writeFile(envFile, [
      'DATABASE_URL=postgres://example.test/relationship_diagram',
      'ADMIN_BOOTSTRAP_PASSWORD=from-file'
    ].join('\n'))

    delete process.env.DATABASE_URL
    process.env.ADMIN_BOOTSTRAP_PASSWORD = 'from-command-line'

    try {
      loadAdminEnvironment(envFile)

      expect(process.env.DATABASE_URL).toBe('postgres://example.test/relationship_diagram')
      expect(process.env.ADMIN_BOOTSTRAP_PASSWORD).toBe('from-command-line')
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  it('allows an explicitly configured environment when the env file is absent', () => {
    process.env.DATABASE_URL = 'postgres://example.test/relationship_diagram'
    process.env.ADMIN_BOOTSTRAP_PASSWORD = 'from-command-line'

    expect(() => loadAdminEnvironment('/path/that/does/not/exist/.env')).not.toThrow()
  })
})
