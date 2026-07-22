import { readFile, writeFile } from 'node:fs/promises'

import {
  parseWorkSnapshotJson,
  type WorkSnapshotInput
} from '../../app/features/graph/work-snapshot.schema'
import { hashSnapshot } from '../../server/features/content/snapshot-hash'
import { GraphDataClient } from './client'
import {
  loadGraphDataEnvironment,
  type GraphDataEnvironment
} from './environment'

const COMMANDS = ['validate', 'list', 'get', 'create', 'update', 'delete', 'versions'] as const
type Command = typeof COMMANDS[number]
type OptionName = 'file' | 'slug' | 'version' | 'out' | 'confirm' | 'confirm-write'

interface ParsedArguments {
  command: Command
  options: Partial<Record<OptionName, string | true>>
}

export interface GraphDataDependencies {
  environment?: GraphDataEnvironment
  fetch?: typeof fetch
  readTextFile?: (path: string) => Promise<string>
  writeTextFile?: (path: string, contents: string) => Promise<void>
  writeOutput?: (output: string) => void
  loadEnvironment?: () => Promise<GraphDataEnvironment>
}

const allowedOptions: Record<Command, OptionName[]> = {
  validate: ['file'],
  list: [],
  get: ['slug', 'version', 'out'],
  create: ['file', 'confirm-write'],
  update: ['slug', 'file', 'confirm-write'],
  delete: ['slug', 'confirm'],
  versions: ['slug']
}

function parseArguments(args: string[]): ParsedArguments {
  const [candidate, ...tokens] = args
  if (!COMMANDS.includes(candidate as Command)) {
    throw new Error(`Expected one command: ${COMMANDS.join(', ')}`)
  }
  const command = candidate as Command
  const options: ParsedArguments['options'] = {}
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (!token?.startsWith('--')) throw new Error(`Unexpected argument: ${token}`)
    const name = token.slice(2) as OptionName
    if (!allowedOptions[command].includes(name)) throw new Error(`Unknown option for ${command}: --${name}`)
    if (options[name] !== undefined) throw new Error(`Duplicate option: --${name}`)
    if (name === 'confirm-write') {
      options[name] = true
      continue
    }
    const value = tokens[index + 1]
    if (!value || value.startsWith('--')) throw new Error(`--${name} requires a value`)
    options[name] = value
    index += 1
  }
  return { command, options }
}

function requireOption(options: ParsedArguments['options'], name: OptionName): string {
  const value = options[name]
  if (typeof value !== 'string' || !value) throw new Error(`--${name} is required`)
  return value
}

function formatSnapshot(snapshot: WorkSnapshotInput): string {
  return `${JSON.stringify(snapshot, null, 2)}\n`
}

function summary(snapshot: WorkSnapshotInput): string {
  return [
    `slug=${snapshot.work.slug}`,
    `factions=${snapshot.factions.length}`,
    `characters=${snapshot.characters.length}`,
    `relationships=${snapshot.relationships.length}`,
    `sources=${snapshot.sources.length}`,
    `evidence=${snapshot.evidence.length}`,
    `sha256=${hashSnapshot(snapshot)}`
  ].join(' ')
}

function targetSummary(environment: GraphDataEnvironment): string {
  return `target=${environment.baseUrl.toString()} mode=${environment.local ? 'local' : 'remote'}`
}

function requireRemoteWriteConfirmation(
  environment: GraphDataEnvironment,
  options: ParsedArguments['options']
): void {
  if (!environment.local && options['confirm-write'] !== true) {
    throw new Error('Remote writes require --confirm-write')
  }
}

async function resolveWork(client: GraphDataClient, slug: string) {
  const { data } = await client.list()
  const work = data.works.find(candidate => candidate.slug === slug)
  if (!work) throw new Error(`Work not found: ${slug}`)
  return work
}

export async function runGraphData(
  args: string[],
  dependencies: GraphDataDependencies = {}
): Promise<void> {
  const { command, options } = parseArguments(args)
  const readTextFile = dependencies.readTextFile ?? (path => readFile(path, 'utf8'))
  const writeTextFile = dependencies.writeTextFile ?? ((path, contents) => writeFile(path, contents, 'utf8'))
  const writeOutput = dependencies.writeOutput ?? (output => process.stdout.write(`${output}\n`))

  const readSnapshot = async (): Promise<WorkSnapshotInput> => (
    parseWorkSnapshotJson(await readTextFile(requireOption(options, 'file')))
  )

  if (command === 'validate') {
    const snapshot = await readSnapshot()
    writeOutput(summary(snapshot))
    return
  }

  const environment = dependencies.environment
    ?? await (dependencies.loadEnvironment ?? loadGraphDataEnvironment)()
  const client = new GraphDataClient(environment, dependencies.fetch)

  if (command === 'list') {
    writeOutput(JSON.stringify((await client.list()).data.works, null, 2))
    return
  }

  if (command === 'create') {
    const snapshot = await readSnapshot()
    requireRemoteWriteConfirmation(environment, options)
    writeOutput(targetSummary(environment))
    writeOutput(summary(snapshot))
    const result = await client.create(snapshot)
    writeOutput(`created slug=${result.data.work.slug} version=${result.data.snapshot.version} etag=${result.etag}`)
    return
  }

  const slug = requireOption(options, 'slug')

  if (command === 'get') {
    const rawVersion = options.version
    if (typeof rawVersion === 'string' && (!Number.isSafeInteger(Number(rawVersion)) || Number(rawVersion) < 1)) {
      throw new Error('--version must be a positive integer')
    }
    const work = await resolveWork(client, slug)
    const result = typeof rawVersion === 'string'
      ? await client.getVersion(work.id, Number(rawVersion))
      : await client.get(work.id)
    const output = formatSnapshot(result.data.snapshot.payload)
    if (typeof options.out === 'string') await writeTextFile(options.out, output)
    else writeOutput(output.trimEnd())
    return
  }

  if (command === 'versions') {
    const work = await resolveWork(client, slug)
    writeOutput(JSON.stringify((await client.versions(work.id)).data.versions, null, 2))
    return
  }

  if (command === 'update') {
    const snapshot = await readSnapshot()
    requireRemoteWriteConfirmation(environment, options)
    const work = await resolveWork(client, slug)
    const current = await client.get(work.id)
    if (!current.etag) throw new Error('Content API did not return the current ETag')
    writeOutput(targetSummary(environment))
    writeOutput(summary(snapshot))
    const result = await client.update(work.id, current.etag, snapshot)
    writeOutput(`updated slug=${result.data.work.slug} version=${result.data.snapshot.version} etag=${result.etag}`)
    return
  }

  const confirmation = options.confirm
  if (confirmation !== slug) throw new Error(`Permanent delete requires --confirm ${slug}`)
  const work = await resolveWork(client, slug)
  const current = await client.get(work.id)
  if (!current.etag) throw new Error('Content API did not return the current ETag')
  await client.delete(work.id, current.etag, slug)
  writeOutput(`deleted slug=${slug}`)
}
