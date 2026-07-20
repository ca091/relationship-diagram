// @vitest-environment node

import { describe, expect, it } from 'vitest'

import { resolveTestDatabaseUrl } from '../setup/test-database'

const localDefault = 'postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram_test'

describe('resolveTestDatabaseUrl', () => {
  it('uses the dedicated local test database by default', () => {
    expect(resolveTestDatabaseUrl(undefined)).toBe(localDefault)
  })

  it('accepts an explicit loopback dedicated test database URL', () => {
    const explicit = 'postgres://tester:secret@localhost:5433/relationship_diagram_test'
    expect(resolveTestDatabaseUrl(explicit)).toBe(explicit)
  })

  it('accepts the IPv6 loopback host', () => {
    const explicit = 'postgres://tester:secret@[::1]:5432/relationship_diagram_test'
    expect(resolveTestDatabaseUrl(explicit)).toBe(explicit)
  })

  it.each([
    'postgres://postgres:postgres@db.example.com:5432/relationship_diagram_test',
    'postgres://postgres:postgres@127.0.0.1:5432/relationship_diagram',
    'not-a-database-url'
  ])('rejects unsafe test database URL %s', (databaseUrl) => {
    expect(() => resolveTestDatabaseUrl(databaseUrl)).toThrow(/test database/i)
  })
})
