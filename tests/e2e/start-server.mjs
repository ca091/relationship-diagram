import { spawn, spawnSync } from 'node:child_process'

const databaseUrl = process.env.TEST_DATABASE_URL
  ?? 'postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test'
const parsed = new URL(databaseUrl)

if (!['127.0.0.1', 'localhost'].includes(parsed.hostname)
  || parsed.pathname !== '/relationship_diagram_test') {
  throw new Error('E2E server refuses to use a non-local or non-test database')
}

const environment = { ...process.env, DATABASE_URL: databaseUrl, TEST_DATABASE_URL: databaseUrl }
const migration = spawnSync('pnpm', ['db:migrate'], {
  cwd: process.cwd(),
  env: environment,
  stdio: 'inherit'
})

if (migration.status !== 0) process.exit(migration.status ?? 1)

const server = spawn('pnpm', ['dev', '--host', '127.0.0.1', '--port', '4173'], {
  cwd: process.cwd(),
  env: environment,
  stdio: 'inherit'
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.kill(signal))
}

server.on('exit', code => process.exit(code ?? 0))
