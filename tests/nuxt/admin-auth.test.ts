// @vitest-environment node

import { createServer, type Server } from 'node:http'

import { eq } from 'drizzle-orm'
import { createApp, toNodeListener } from 'h3'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { closeDatabase, createDatabase } from '../../server/database/client'
import { account, session, user, verification } from '../../server/database/auth-schema'
import { resolveTestDatabaseUrl } from '../setup/test-database'

const databaseUrl = resolveTestDatabaseUrl()
const adminEmail = 'admin-auth-test@example.com'
const otherEmail = 'other-admin-auth-test@example.com'
const adminPassword = 'test-admin-password'

const database = createDatabase(databaseUrl)

let server: Server | undefined
let baseUrl: string
let bootstrapAdministrator: typeof import('../../scripts/create-admin').bootstrapAdministrator

async function cleanAuthRows() {
  await database.db.delete(verification)
  await database.db.delete(session)
  await database.db.delete(account)
  await database.db.delete(user).where(eq(user.email, adminEmail))
  await database.db.delete(user).where(eq(user.email, otherEmail))
}

async function post(path: string, body: Record<string, unknown>) {
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })
}

beforeAll(async () => {
  process.env.DATABASE_URL = databaseUrl
  process.env.BETTER_AUTH_SECRET = 'test-only-better-auth-secret-at-least-32-characters'
  process.env.BETTER_AUTH_URL = 'http://127.0.0.1'
  process.env.ADMIN_BOOTSTRAP_PASSWORD = adminPassword

  const [{ default: authHandler }, bootstrapModule] = await Promise.all([
    import('../../server/api/auth/[...all]'),
    import('../../scripts/create-admin')
  ])
  bootstrapAdministrator = bootstrapModule.bootstrapAdministrator

  const app = createApp()
  app.use(authHandler)
  const testServer = createServer(toNodeListener(app))
  server = testServer
  await new Promise<void>(resolve => testServer.listen(0, '127.0.0.1', resolve))

  const address = testServer.address()
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to TCP')
  baseUrl = `http://127.0.0.1:${address.port}`
})

beforeEach(async () => {
  await cleanAuthRows()
  process.env.ADMIN_BOOTSTRAP_PASSWORD = adminPassword
})

afterAll(async () => {
  try {
    await cleanAuthRows()
  } finally {
    await closeDatabase()
    await database.close()
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server?.close(error => error ? reject(error) : resolve())
      })
    }
  }
})

describe('administrator authentication', () => {
  it('rejects public email sign-up with an explicit auth error', async () => {
    const response = await post('/api/auth/sign-up/email', {
      email: adminEmail,
      name: 'Public Signup',
      password: adminPassword
    })

    expect(response.status).toBeGreaterThanOrEqual(400)
    await expect(response.json()).resolves.toMatchObject({
      code: 'EMAIL_PASSWORD_SIGN_UP_DISABLED'
    })
    await expect(database.db.select().from(user).where(eq(user.email, adminEmail)))
      .resolves.toHaveLength(0)
  })

  it('returns 401 for an invalid administrator password', async () => {
    await bootstrapAdministrator({ email: adminEmail, name: 'Test Administrator' })

    const response = await post('/api/auth/sign-in/email', {
      email: adminEmail,
      password: 'wrong-password'
    })

    expect(response.status).toBe(401)
  })

  it('signs in a bootstrapped administrator and exposes its server-owned role in the session', async () => {
    await bootstrapAdministrator({ email: adminEmail, name: 'Test Administrator' })

    const signInResponse = await post('/api/auth/sign-in/email', {
      email: adminEmail,
      password: adminPassword
    })
    const signInBody = await signInResponse.json()

    expect(signInResponse.status).toBe(200)
    expect(signInBody.user.role).toBe('admin')

    const sessionResponse = await fetch(`${baseUrl}/api/auth/get-session`, {
      headers: { cookie: signInResponse.headers.get('set-cookie') ?? '' }
    })

    expect(sessionResponse.status).toBe(200)
    await expect(sessionResponse.json()).resolves.toMatchObject({
      user: { email: adminEmail, role: 'admin' }
    })
  })

  it('is idempotent for the same administrator and rejects a second administrator', async () => {
    const first = await bootstrapAdministrator({ email: adminEmail, name: 'Test Administrator' })
    const repeated = await bootstrapAdministrator({ email: adminEmail, name: 'Renamed Administrator' })

    expect(repeated.id).toBe(first.id)
    await expect(bootstrapAdministrator({ email: otherEmail, name: 'Other Administrator' }))
      .rejects.toThrow('Administrator already exists')
    await expect(database.db.select().from(user).where(eq(user.role, 'admin')))
      .resolves.toHaveLength(1)
  })
})
