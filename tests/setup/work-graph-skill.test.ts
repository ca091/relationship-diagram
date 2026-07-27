// @vitest-environment node

import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { workSnapshotInputSchema } from '../../app/features/graph/work-snapshot.schema'

const skillRoot = resolve(process.cwd(), '.agents/skills/work-graph-data')

async function readSkillFile(path: string): Promise<string> {
  return readFile(resolve(skillRoot, path), 'utf8')
}

describe('work-graph-data repository skill', () => {
  it('has discoverable frontmatter and all deterministic CLI commands', async () => {
    const skill = await readSkillFile('SKILL.md')

    expect(skill).toMatch(/^---\nname: work-graph-data\ndescription: Use when [^\n]+\n---/)
    for (const command of ['validate', 'list', 'get', 'create', 'update', 'delete', 'versions']) {
      expect(skill).toContain(`graph:data ${command}`)
    }
    expect(skill).toContain('RELATIONSHIP_API_BASE_URL')
    expect(skill).toContain('RELATIONSHIP_API_KEY')
  })

  it('defines the researched full-snapshot create and update workflow', async () => {
    const [skill, researchPolicy] = await Promise.all([
      readSkillFile('SKILL.md'),
      readSkillFile('references/research-policy.md')
    ])

    expect(skill).toMatch(/exact (?:work|adaptation)/i)
    expect(skill).toMatch(/primary|reputable/i)
    expect(skill).toMatch(/stable keys?/i)
    expect(skill).toMatch(/existing keys?|preserve.*keys?|retain.*keys?/i)
    expect(skill).toMatch(/complete snapshot|full snapshot/i)
    expect(skill).toMatch(/verify.*public graph/i)
    expect(researchPolicy).toMatch(/short excerpts?/i)
    expect(researchPolicy).toMatch(/source/i)
    expect(researchPolicy).toMatch(/evidence/i)
  })

  it('requires a semantic completeness audit before snapshot validation', async () => {
    const [skill, completenessAudit, auditScript, exampleLedger] = await Promise.all([
      readSkillFile('SKILL.md'),
      readSkillFile('references/completeness-audit.md'),
      readSkillFile('scripts/audit-snapshot.mjs'),
      readSkillFile('assets/example-coverage-ledger.json')
    ])

    expect(skill).toContain('references/completeness-audit.md')
    expect(skill).toContain('scripts/audit-snapshot.mjs')
    expect(skill).toMatch(/completeness audit/i)
    expect(completenessAudit).toMatch(/character candidate ledger/i)
    expect(completenessAudit).toMatch(/relationship candidate matrix/i)
    expect(completenessAudit).toMatch(/isolated|degree/i)
    expect(completenessAudit).toMatch(/excluded|exclusion/i)
    expect(completenessAudit).toMatch(/schema validation.*completeness/i)
    expect(auditScript).toContain("'structural-only'")
    expect(auditScript).toContain('unreviewedImportanceThreePairs')
    expect(auditScript).toContain('unreviewedSummaryMentionPairs')
    expect(auditScript).toContain('isolatedCharactersWithoutReview')
    expect(JSON.parse(exampleLedger)).toMatchObject({
      characterCandidates: expect.arrayContaining([
        expect.objectContaining({ reviewedLowDegree: true })
      ])
    })
  })

  it('documents write safeguards, temporary-file cleanup, and forbidden shortcuts', async () => {
    const skill = await readSkillFile('SKILL.md')

    expect(skill).toContain('--confirm-write')
    expect(skill).toContain('--confirm <exact-slug>')
    expect(skill).toContain('mktemp -d')
    expect(skill).toMatch(/delete.*temporary directory.*success/i)
    expect(skill).toMatch(/print.*path.*failure/i)
    expect(skill).toMatch(/direct database access/i)
    expect(skill).toMatch(/Cytoscape elements/i)
    expect(skill).toMatch(/secrets?.*(?:files?|logs?)/i)
    expect(skill).toMatch(/stale.*retr(?:y|ies)/i)
    expect(skill).toMatch(/unconfirmed deletion/i)
  })

  it('ships a contract reference and a schema-valid example snapshot', async () => {
    const [contract, example] = await Promise.all([
      readSkillFile('references/snapshot-contract.md'),
      readSkillFile('assets/example-snapshot.json')
    ])

    expect(contract).toContain('WorkSnapshotInput')
    expect(contract).toContain('layouts')
    expect(contract).toMatch(/stable key/i)
    expect(contract).toMatch(/source/i)
    expect(contract).toMatch(/evidence/i)
    expect(() => workSnapshotInputSchema.parse(JSON.parse(example))).not.toThrow()
  })
})
