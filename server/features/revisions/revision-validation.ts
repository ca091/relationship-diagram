import type { PublishIssue } from './revision.schema'

type Origin = 'manual' | 'ai'
type ReviewStatus = 'confirmed' | 'needs_review' | 'rejected'

interface ManagedEntity {
  stableKey: string
  origin: Origin
  reviewStatus: ReviewStatus
}

export interface RevisionValidationData {
  work: { totalUnits: number }
  factions: readonly ManagedEntity[]
  characters: readonly (ManagedEntity & {
    factionKey?: string
    introducedAt: number
    revealedAt: number
  })[]
  relationships: readonly (ManagedEntity & {
    sourceKey: string
    targetKey: string
    activeFrom: number
    activeTo?: number
    revealedAt: number
  })[]
  sources: readonly { stableKey: string }[]
  evidence: readonly {
    stableKey: string
    targetKind: 'character' | 'relationship'
    targetKey: string
    sourceKey: string
  }[]
  layouts: {
    faction?: { positions: Record<string, { x: number, y: number }> }
    free?: { positions: Record<string, { x: number, y: number }> }
  }
}

function issue(
  code: string,
  severity: 'blocking' | 'warning',
  entityKind: NonNullable<PublishIssue['entityKind']>,
  entityKey: string,
  path: (string | number)[],
  message: string
): PublishIssue {
  return {
    id: `${code}:${entityKind}:${entityKey}`,
    code,
    severity,
    entityKind,
    entityKey,
    path,
    message
  }
}

function duplicateKeyIssues(
  kind: 'faction' | 'character' | 'relationship' | 'source',
  items: readonly { stableKey: string }[]
): PublishIssue[] {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const item of items) {
    if (seen.has(item.stableKey)) duplicates.add(item.stableKey)
    seen.add(item.stableKey)
  }
  return [...duplicates].sort().map(key => issue(
    `${kind}.duplicate_key`,
    'blocking',
    kind,
    key,
    [`${kind}s`, key],
    `Stable key 重复：${key}`
  ))
}

function reviewIssues(
  kind: 'faction' | 'character' | 'relationship',
  entity: ManagedEntity,
  hasEvidence: boolean
): PublishIssue[] {
  const issues: PublishIssue[] = []
  if (entity.reviewStatus === 'rejected') {
    issues.push(issue(
      `${kind}.rejected`,
      'blocking',
      kind,
      entity.stableKey,
      [`${kind}s`, entity.stableKey, 'reviewStatus'],
      '内容已被标记为拒绝'
    ))
  }
  if (entity.origin === 'ai' && entity.reviewStatus !== 'confirmed') {
    issues.push(issue(
      `${kind}.ai_needs_review`,
      'blocking',
      kind,
      entity.stableKey,
      [`${kind}s`, entity.stableKey, 'reviewStatus'],
      'AI 内容尚未完成人工确认'
    ))
  }
  if (entity.origin === 'ai' && kind !== 'faction' && !hasEvidence) {
    issues.push(issue(
      `${kind}.ai_missing_evidence`,
      'blocking',
      kind,
      entity.stableKey,
      [`${kind}s`, entity.stableKey, 'evidence'],
      'AI 内容必须关联来源'
    ))
  }
  if (entity.origin === 'manual' && kind === 'relationship' && !hasEvidence) {
    issues.push(issue(
      'relationship.missing_evidence',
      'warning',
      'relationship',
      entity.stableKey,
      ['relationships', entity.stableKey],
      '人工关系尚未关联来源'
    ))
  }
  return issues
}

export function validateRevisionData(data: RevisionValidationData): PublishIssue[] {
  const issues: PublishIssue[] = [
    ...duplicateKeyIssues('faction', data.factions),
    ...duplicateKeyIssues('character', data.characters),
    ...duplicateKeyIssues('relationship', data.relationships),
    ...duplicateKeyIssues('source', data.sources)
  ]
  const factionKeys = new Set(data.factions.map(item => item.stableKey))
  const characterKeys = new Set(data.characters.map(item => item.stableKey))
  const sourceKeys = new Set(data.sources.map(item => item.stableKey))
  const evidenceTargets = new Set(data.evidence.map(item => `${item.targetKind}:${item.targetKey}`))

  for (const faction of data.factions) {
    issues.push(...reviewIssues('faction', faction, false))
  }

  for (const character of data.characters) {
    if (character.factionKey && !factionKeys.has(character.factionKey)) {
      issues.push(issue(
        'character.unknown_faction',
        'blocking',
        'character',
        character.stableKey,
        ['characters', character.stableKey, 'factionKey'],
        `未知阵营：${character.factionKey}`
      ))
    }
    if (character.introducedAt > data.work.totalUnits || character.revealedAt > data.work.totalUnits) {
      issues.push(issue(
        'character.timeline_out_of_range',
        'blocking',
        'character',
        character.stableKey,
        ['characters', character.stableKey],
        '人物时间点超出作品范围'
      ))
    }
    issues.push(...reviewIssues(
      'character',
      character,
      evidenceTargets.has(`character:${character.stableKey}`)
    ))
  }

  for (const relationship of data.relationships) {
    if (!characterKeys.has(relationship.sourceKey)) {
      issues.push(issue(
        'relationship.unknown_source',
        'blocking',
        'relationship',
        relationship.stableKey,
        ['relationships', relationship.stableKey, 'sourceKey'],
        `未知起点人物：${relationship.sourceKey}`
      ))
    }
    if (!characterKeys.has(relationship.targetKey)) {
      issues.push(issue(
        'relationship.unknown_target',
        'blocking',
        'relationship',
        relationship.stableKey,
        ['relationships', relationship.stableKey, 'targetKey'],
        `未知终点人物：${relationship.targetKey}`
      ))
    }
    if (relationship.activeTo !== undefined && relationship.activeTo < relationship.activeFrom) {
      issues.push(issue(
        'relationship.invalid_active_range',
        'blocking',
        'relationship',
        relationship.stableKey,
        ['relationships', relationship.stableKey, 'activeTo'],
        '关系结束时间不得早于开始时间'
      ))
    }
    if (
      relationship.activeFrom > data.work.totalUnits
      || relationship.revealedAt > data.work.totalUnits
      || (relationship.activeTo !== undefined && relationship.activeTo > data.work.totalUnits)
    ) {
      issues.push(issue(
        'relationship.timeline_out_of_range',
        'blocking',
        'relationship',
        relationship.stableKey,
        ['relationships', relationship.stableKey],
        '关系时间点超出作品范围'
      ))
    }
    issues.push(...reviewIssues(
      'relationship',
      relationship,
      evidenceTargets.has(`relationship:${relationship.stableKey}`)
    ))
  }

  data.evidence.forEach((evidence) => {
    if (!sourceKeys.has(evidence.sourceKey)) {
      issues.push(issue(
        'evidence.unknown_source',
        'blocking',
        'evidence',
        evidence.stableKey,
        ['evidence', evidence.stableKey, 'sourceKey'],
        `未知来源：${evidence.sourceKey}`
      ))
    }
  })

  for (const mode of ['faction', 'free'] as const) {
    const layout = data.layouts[mode]
    if (!layout) {
      issues.push(issue(
        'layout.missing_mode',
        'blocking',
        'layout',
        mode,
        ['layouts', mode],
        `缺少${mode}布局`
      ))
      continue
    }
    for (const characterKey of characterKeys) {
      if (!(characterKey in layout.positions)) {
        issues.push(issue(
          'layout.missing_character',
          'blocking',
          'layout',
          `${mode}:${characterKey}`,
          ['layouts', mode, 'positions', characterKey],
          `布局缺少人物坐标：${characterKey}`
        ))
      }
    }
    for (const positionKey of Object.keys(layout.positions)) {
      if (!characterKeys.has(positionKey)) {
        issues.push(issue(
          'layout.unknown_character',
          'blocking',
          'layout',
          `${mode}:${positionKey}`,
          ['layouts', mode, 'positions', positionKey],
          `布局包含未知人物：${positionKey}`
        ))
      }
    }
  }

  return issues
}
