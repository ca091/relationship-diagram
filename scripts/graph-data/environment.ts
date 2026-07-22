import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export interface GraphDataEnvironment {
  baseUrl: URL
  apiKey: string
  local: boolean
}

type EnvironmentValues = Readonly<Record<string, string | undefined>>

export function isLocalApiUrl(value: string | URL): boolean {
  const url = value instanceof URL ? value : new URL(value)
  return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname.toLowerCase())
}

export function parseEnvFile(source: string): Record<string, string> {
  const values: Record<string, string> = {}
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match?.[1] || match[2] === undefined) continue
    let value = match[2]
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    } else {
      value = value.replace(/\s+#.*$/, '')
    }
    values[match[1]] = value
  }
  return values
}

export function resolveGraphDataEnvironment(
  processValues: EnvironmentValues,
  fileValues: EnvironmentValues = {}
): GraphDataEnvironment {
  const baseUrlValue = processValues.RELATIONSHIP_API_BASE_URL
    || fileValues.RELATIONSHIP_API_BASE_URL
  const apiKey = processValues.RELATIONSHIP_API_KEY || fileValues.RELATIONSHIP_API_KEY
  if (!baseUrlValue) throw new Error('RELATIONSHIP_API_BASE_URL is required')
  if (!apiKey) throw new Error('RELATIONSHIP_API_KEY is required')

  const baseUrl = new URL(baseUrlValue)
  if (!['http:', 'https:'].includes(baseUrl.protocol) || baseUrl.username || baseUrl.password) {
    throw new Error('RELATIONSHIP_API_BASE_URL must be an HTTP(S) URL without credentials')
  }
  baseUrl.pathname = baseUrl.pathname.replace(/\/$/, '') || '/'
  return { baseUrl, apiKey, local: isLocalApiUrl(baseUrl) }
}

export async function loadGraphDataEnvironment(
  cwd = process.cwd(),
  processValues: EnvironmentValues = process.env
): Promise<GraphDataEnvironment> {
  let fileValues: Record<string, string> = {}
  try {
    fileValues = parseEnvFile(await readFile(resolve(cwd, '.env'), 'utf8'))
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
  }
  return resolveGraphDataEnvironment(processValues, fileValues)
}
