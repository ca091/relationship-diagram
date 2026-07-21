import { pathToFileURL } from 'node:url'
import { loadEnvFile } from 'node:process'

import { eq } from 'drizzle-orm'

import { createAuth } from '../server/auth/create-auth'
import { createDatabase } from '../server/database/client'
import { user } from '../server/database/auth-schema'

interface BootstrapAdministratorOptions {
  email: string
  name?: string
}

interface Administrator {
  id: string
  email: string
  name: string
  role: 'admin'
}

interface CliOptions {
  email?: string
  name?: string
}

export function loadAdminEnvironment(path = '.env') {
  try {
    loadEnvFile(path)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

function requirePassword(): string {
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD
  if (!password || password.length < 8 || password.length > 128) {
    throw new Error('ADMIN_BOOTSTRAP_PASSWORD must contain 8 to 128 characters')
  }
  return password
}

function requireDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error('DATABASE_URL is required to create the administrator')
  return databaseUrl
}

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase()
  if (!normalized) throw new Error('--email is required')
  return normalized
}

function isSingleAdminConflict(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'constraint_name' in error
    && error.constraint_name === 'user_single_admin_idx'
}

export async function bootstrapAdministrator({
  email,
  name
}: BootstrapAdministratorOptions): Promise<Administrator> {
  const normalizedEmail = normalizeEmail(email)
  const password = requirePassword()
  const database = createDatabase(requireDatabaseUrl())

  try {
    return await database.db.transaction(async (transaction) => {
      const existingAdministrator = await transaction.query.user.findFirst({
        where: eq(user.role, 'admin')
      })

      if (existingAdministrator) {
        if (existingAdministrator.email === normalizedEmail) {
          return {
            id: existingAdministrator.id,
            email: existingAdministrator.email,
            name: existingAdministrator.name,
            role: 'admin' as const
          }
        }
        throw new Error('Administrator already exists')
      }

      const existingUser = await transaction.query.user.findFirst({
        where: eq(user.email, normalizedEmail)
      })
      if (existingUser) {
        throw new Error('A non-administrator user already exists with this email')
      }

      const bootstrapAuth = createAuth({
        database: transaction,
        disableSignUp: false
      })
      const created = await bootstrapAuth.api.signUpEmail({
        body: {
          email: normalizedEmail,
          name: name?.trim() || normalizedEmail,
          password
        }
      })

      const [administrator] = await transaction.update(user)
        .set({ role: 'admin' })
        .where(eq(user.id, created.user.id))
        .returning()

      if (!administrator) throw new Error('Failed to promote the administrator')

      return {
        id: administrator.id,
        email: administrator.email,
        name: administrator.name,
        role: 'admin' as const
      }
    })
  } catch (error) {
    if (isSingleAdminConflict(error)) {
      throw new Error('Administrator already exists', { cause: error })
    }
    throw error
  } finally {
    await database.close()
  }
}

function parseCliOptions(arguments_: string[]): CliOptions {
  const options: CliOptions = {}

  for (let index = 0; index < arguments_.length; index += 1) {
    const argument = arguments_[index]
    if (argument === '--email') options.email = arguments_[index += 1]
    if (argument === '--name') options.name = arguments_[index += 1]
  }

  return options
}

async function main() {
  const options = parseCliOptions(process.argv.slice(2))
  if (!options.email) throw new Error('Usage: pnpm admin:create -- --email <email> [--name <name>]')

  const administrator = await bootstrapAdministrator({
    email: options.email,
    name: options.name
  })
  console.log(`Administrator ready: ${administrator.email}`)
}

const entrypoint = process.argv[1]
if (entrypoint && import.meta.url === pathToFileURL(entrypoint).href) {
  loadAdminEnvironment()
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Failed to create administrator')
    process.exitCode = 1
  })
}
