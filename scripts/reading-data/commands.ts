import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'

import { parseWorkSnapshotJson } from '../../app/features/graph/work-snapshot.schema'
import { matchReadingGraph, readingManifestSchema, type ReadingManifest } from '../../app/features/reading/reading.schema'
import { createReadingArchive, readReadingArchive } from '../../server/features/reading/reading-archive'
import { parseEnvFile } from '../graph-data/environment'

export async function runReadingData(args: string[], output: (value: string) => void = value => { process.stdout.write(`${value}\n`) }): Promise<void> {
  const { positionals, values } = parseArgs({
    args, allowPositionals: true,
    options: {
      manifest: { type: 'string' }, 'content-dir': { type: 'string' },
      snapshot: { type: 'string' }, out: { type: 'string' }, file: { type: 'string' }
    }
  })
  const command = positionals[0]
  if (positionals.length !== 1 || !['pack', 'validate'].includes(command ?? '')) {
    throw new Error('Expected reading:data pack or validate')
  }
  const allowed = command === 'pack' ? ['manifest', 'content-dir', 'snapshot', 'out'] : ['file', 'snapshot']
  if (Object.keys(values).some(key => !allowed.includes(key))) throw new Error('Option does not apply to this command')
  const required = (name: keyof typeof values): string => {
    const value = values[name]
    if (!value) throw new Error(`--${name} is required`)
    return value
  }
  const checkGraph = async (manifest: ReadingManifest) => {
    const snapshot = parseWorkSnapshotJson(await readFile(required('snapshot'), 'utf8'))
    const link = matchReadingGraph(manifest, { id: 'local-validation', ...snapshot.work })
    if (!link.compatible) throw new Error(link.reason ?? 'Reading graph mismatch')
  }

  if (command === 'validate') {
    const archive = readReadingArchive(await readFile(required('file')))
    archive.validateText()
    if (values.snapshot) await checkGraph(archive.manifest)
    output(JSON.stringify({ slug: archive.manifest.work.slug, chapters: archive.manifest.chapters.length, valid: true }))
    return
  }

  const manifest = readingManifestSchema.parse(JSON.parse(await readFile(required('manifest'), 'utf8')))
  await checkGraph(manifest)
  const contentDirectory = resolve(required('content-dir'))
  const texts: Record<string, string> = {}
  for (const chapter of manifest.chapters) {
    if (chapter.file) {
      const bytes = await readFile(resolve(contentDirectory, chapter.file))
      texts[chapter.file] = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    }
  }
  const bytes = createReadingArchive(manifest, texts)
  let fileEnvironment: Record<string, string> = {}
  try { fileEnvironment = parseEnvFile(await readFile('.env', 'utf8')) } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
  }
  const destination = values.out ? resolve(values.out)
    : resolve(process.env.READING_DATA_DIR || fileEnvironment.READING_DATA_DIR || 'reading-data', `${manifest.work.slug}.zip`)
  await mkdir(dirname(destination), { recursive: true })
  const temporary = `${destination}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, bytes, { flag: 'wx' })
    await rename(temporary, destination)
  } finally {
    await rm(temporary, { force: true })
  }
  output(JSON.stringify({ slug: manifest.work.slug, chapters: manifest.chapters.length, path: destination }))
}
