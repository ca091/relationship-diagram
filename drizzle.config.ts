import { defineConfig } from 'drizzle-kit'

const databaseUrl = process.env.DATABASE_URL

export default defineConfig({
  dialect: 'postgresql',
  schema: [
    './server/database/schema.ts',
    './server/database/auth-schema.ts'
  ],
  out: './drizzle',
  ...(databaseUrl
    ? { dbCredentials: { url: databaseUrl } }
    : {})
})
