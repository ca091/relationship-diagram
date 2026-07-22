export type RevisionStatus = 'draft' | 'review' | 'published' | 'archived'
export type IssueSeverity = 'blocking' | 'warning'

export interface PublishIssueDTO {
  id: string
  code: string
  severity: IssueSeverity
  entityKind?: string
  entityKey?: string
  path?: (string | number)[]
  message: string
}

export interface RevisionValidationDTO {
  revisionId: string
  contentVersion: number
  issues: PublishIssueDTO[]
}

export interface CollectionDiffDTO {
  added: string[]
  updated: string[]
  removed: string[]
}

export interface ImportPreviewDTO {
  revisionId: string
  contentVersion: number
  previewHash: string
  diff: {
    work: { changed: boolean }
    factions: CollectionDiffDTO
    characters: CollectionDiffDTO
    relationships: CollectionDiffDTO
    sources: CollectionDiffDTO
    evidence: CollectionDiffDTO
    layouts: { factionChanged: boolean, freeChanged: boolean }
  }
  issues: PublishIssueDTO[]
}

export interface ManagedRevisionDTO {
  workId: string
  work: {
    slug: string
    title: string
    unitType: 'episode' | 'chapter'
    totalUnits: number
  }
  revision: {
    id: string
    version: number
    status: RevisionStatus
    baseRevisionId: string | null
    contentVersion: number
  }
  factions: unknown[]
  characters: unknown[]
  relationships: unknown[]
  sources: unknown[]
  evidence: unknown[]
  layouts: Record<string, unknown>
}

export interface ManagedWorkSummaryDTO {
  id: string
  slug: string
  title: string
  unitType: 'episode' | 'chapter'
  totalUnits: number
  updatedAt: string
  currentPublished?: { id: string, version: number }
  activeRevision?: {
    id: string
    version: number
    status: 'draft' | 'review'
    updatedAt: string
  }
  history: { id: string, version: number, status: 'published' | 'archived' }[]
}

export interface RevisionHistoryItemDTO {
  id: string
  version: number
  status: RevisionStatus
  baseRevisionId: string | null
  contentVersion: number
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  isCurrentPublished: boolean
}

export interface RevisionDiffDTO {
  baseRevisionId: string | null
  revisionId: string
  diff: ImportPreviewDTO['diff']
}
