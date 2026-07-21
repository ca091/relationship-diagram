import { getDatabase, type Database } from '../../database/client'
import {
  loadManagedRevisionSnapshot,
  replaceManagedRevision
} from '../revisions/revision.repository'
import {
  diffRevisions,
  type ComparableRevision,
  type RevisionDiff
} from '../revisions/revision-diff'
import { validateRevisionData } from '../revisions/revision-validation'
import type { PublishIssue } from '../revisions/revision.schema'
import {
  hashImportSnapshot,
  normalizeImportSnapshot,
  type NormalizedImportSnapshot
} from './import-normalizer'
import { parseImportJson } from './import.schema'

export class ImportPreviewMismatchError extends Error {
  constructor() {
    super('Import preview no longer matches the submitted snapshot')
    this.name = 'ImportPreviewMismatchError'
  }
}

function comparableImport(snapshot: NormalizedImportSnapshot): ComparableRevision {
  return {
    work: snapshot.work,
    factions: snapshot.factions.map(({ key, ...item }) => ({ stableKey: key, ...item })),
    characters: snapshot.characters.map(({ key, ...item }) => ({ stableKey: key, ...item })),
    relationships: snapshot.relationships.map(({ key, ...item }) => ({ stableKey: key, ...item })),
    sources: snapshot.sources.map(({ key, ...item }) => ({ stableKey: key, ...item })),
    evidence: snapshot.evidence.map(item => ({
      stableKey: `${item.targetKind}:${item.targetKey}:${item.sourceKey}`,
      ...item
    })),
    layouts: snapshot.layouts
  }
}

export interface ImportPreview {
  revisionId: string
  contentVersion: number
  previewHash: string
  normalized: NormalizedImportSnapshot
  diff: RevisionDiff
  issues: readonly PublishIssue[]
}

function validateImportSnapshot(snapshot: NormalizedImportSnapshot): PublishIssue[] {
  return validateRevisionData({
    work: snapshot.work,
    factions: snapshot.factions.map(({ key, ...item }) => ({ stableKey: key, ...item })),
    characters: snapshot.characters.map(({ key, ...item }) => ({ stableKey: key, ...item })),
    relationships: snapshot.relationships.map(({ key, ...item }) => ({ stableKey: key, ...item })),
    sources: snapshot.sources.map(item => ({ stableKey: item.key })),
    evidence: snapshot.evidence.map(item => ({
      stableKey: `${item.targetKind}:${item.targetKey}:${item.sourceKey}`,
      ...item
    })),
    layouts: snapshot.layouts
  })
}

export async function previewImport(
  db: Database,
  input: { workId: string, revisionId: string, rawJson: string }
): Promise<ImportPreview> {
  const normalized = normalizeImportSnapshot(parseImportJson(input.rawJson))
  const current = await loadManagedRevisionSnapshot(db, input.workId, input.revisionId)
  return {
    revisionId: current.revision.id,
    contentVersion: current.revision.contentVersion,
    previewHash: hashImportSnapshot(normalized),
    normalized,
    diff: diffRevisions(current, comparableImport(normalized)),
    issues: validateImportSnapshot(normalized)
  }
}

export async function commitImport(
  db: Database,
  input: {
    workId: string
    revisionId: string
    rawJson: string
    contentVersion: number
    previewHash: string
  }
): Promise<{ contentVersion: number }> {
  const normalized = normalizeImportSnapshot(parseImportJson(input.rawJson))
  if (hashImportSnapshot(normalized) !== input.previewHash) {
    throw new ImportPreviewMismatchError()
  }

  return replaceManagedRevision(db, { ...input, snapshot: normalized })
}

export function previewImportWithApplicationDatabase(
  input: Parameters<typeof previewImport>[1]
) {
  return previewImport(getDatabase(), input)
}

export function commitImportWithApplicationDatabase(
  input: Parameters<typeof commitImport>[1]
) {
  return commitImport(getDatabase(), input)
}
