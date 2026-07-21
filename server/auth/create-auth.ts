import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth'

import { getDatabase } from '../database/client'
import * as schema from '../database/schema'

type AuthDatabase = Parameters<typeof drizzleAdapter>[0]

export interface AuthEnvironment {
  [key: string]: string | undefined
  BETTER_AUTH_SECRET?: string
  BETTER_AUTH_URL?: string
}

export interface CreateAuthOptions {
  database?: AuthDatabase
  disableSignUp?: boolean
  environment?: AuthEnvironment
}

function requireEnvironmentValue(
  environment: AuthEnvironment,
  key: keyof AuthEnvironment
): string {
  const value = environment[key]
  if (!value) throw new Error(`${key} is required to configure authentication`)
  return value
}

export function createAuth({
  database = getDatabase(),
  disableSignUp = true,
  environment = process.env
}: CreateAuthOptions = {}) {
  return betterAuth({
    appName: 'Relationship Diagram',
    secret: requireEnvironmentValue(environment, 'BETTER_AUTH_SECRET'),
    baseURL: requireEnvironmentValue(environment, 'BETTER_AUTH_URL'),
    database: drizzleAdapter(database, {
      provider: 'pg',
      schema
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp,
      autoSignIn: false,
      minPasswordLength: 8,
      maxPasswordLength: 128
    },
    user: {
      additionalFields: {
        role: {
          type: ['user', 'admin'],
          required: true,
          defaultValue: 'user',
          input: false
        }
      }
    }
  })
}
