#!/usr/bin/env node

import { readFile } from 'node:fs/promises'

const [snapshotPath, ledgerPath] = process.argv.slice(2)

if (!snapshotPath) {
  console.error('Usage: node audit-snapshot.mjs <snapshot.json> [coverage-ledger.json]')
  process.exit(2)
}

const readJson = async path => JSON.parse(await readFile(path, 'utf8'))
const snapshot = await readJson(snapshotPath)
const ledger = ledgerPath ? await readJson(ledgerPath) : undefined

const characters = Array.isArray(snapshot.characters) ? snapshot.characters : []
const relationships = Array.isArray(snapshot.relationships) ? snapshot.relationships : []
const factions = Array.isArray(snapshot.factions) ? snapshot.factions : []
const evidence = Array.isArray(snapshot.evidence) ? snapshot.evidence : []
const sources = Array.isArray(snapshot.sources) ? snapshot.sources : []

const characterByKey = new Map(characters.map(character => [character.key, character]))
const relationshipByKey = new Map(relationships.map(relationship => [relationship.key, relationship]))
const sourceKeys = new Set(sources.map(source => source.key))
const degree = new Map(characters.map(character => [character.key, 0]))
const connectedPairs = new Set()

const pairKey = (left, right) => [left, right].sort().join('\u0000')

for (const relationship of relationships) {
  if (degree.has(relationship.sourceKey)) {
    degree.set(relationship.sourceKey, degree.get(relationship.sourceKey) + 1)
  }
  if (degree.has(relationship.targetKey)) {
    degree.set(relationship.targetKey, degree.get(relationship.targetKey) + 1)
  }
  connectedPairs.add(pairKey(relationship.sourceKey, relationship.targetKey))
}

const characterEvidence = new Set(
  evidence.filter(item => item.targetKind === 'character').map(item => item.targetKey)
)
const relationshipEvidence = new Set(
  evidence.filter(item => item.targetKind === 'relationship').map(item => item.targetKey)
)

const errors = {
  charactersWithoutEvidence: characters
    .filter(character => !characterEvidence.has(character.key))
    .map(character => character.key),
  relationshipsWithoutEvidence: relationships
    .filter(relationship => !relationshipEvidence.has(relationship.key))
    .map(relationship => relationship.key),
  ledgerCharactersMissingFromSnapshot: [],
  snapshotCharactersMissingFromLedger: [],
  ledgerRelationshipsMissingFromSnapshot: [],
  snapshotRelationshipsMissingFromLedger: [],
  unreviewedImportanceThreePairs: [],
  unreviewedSummaryMentionPairs: [],
  isolatedCharactersWithoutReview: [],
  lowDegreeCoreCharactersWithoutReview: [],
  candidatesWithoutReasons: [],
  candidatesWithoutSources: [],
  candidateSourcesMissingFromSnapshot: [],
  relationshipCandidatesWithUnknownCharacters: [],
  candidatesWithInvalidDisposition: []
}

const isolatedCharacters = characters
  .filter(character => degree.get(character.key) === 0)
  .map(character => character.key)
const lowDegreeImportanceThreeCharacters = characters
  .filter(character => character.importance === 3 && degree.get(character.key) <= 1)
  .map(character => ({ key: character.key, degree: degree.get(character.key) }))
const factionsWithoutRelationships = factions
  .filter((faction) => {
    const members = characters.filter(character => character.factionKey === faction.key)
    return members.length > 0 && members.every(character => degree.get(character.key) === 0)
  })
  .map(faction => faction.key)

const namesByCharacter = characters.map(character => ({
  key: character.key,
  names: [character.name, ...(character.aliases ?? [])].filter(Boolean)
}))
const unlinkedSummaryMentions = []

for (const character of characters) {
  for (const other of namesByCharacter) {
    if (other.key === character.key || connectedPairs.has(pairKey(character.key, other.key))) continue
    if (other.names.some(name => name.length >= 2 && character.summary?.includes(name))) {
      unlinkedSummaryMentions.push({ characterKey: character.key, mentionedCharacterKey: other.key })
    }
  }
}

const excludedCandidates = []
const uncertainCandidates = []

if (ledger) {
  const characterCandidates = Array.isArray(ledger.characterCandidates)
    ? ledger.characterCandidates
    : []
  const relationshipCandidates = Array.isArray(ledger.relationshipCandidates)
    ? ledger.relationshipCandidates
    : []
  const includedCharacterCandidates = new Set(
    characterCandidates.filter(candidate => candidate.disposition === 'include').map(candidate => candidate.key)
  )
  const includedRelationshipCandidates = new Set(
    relationshipCandidates
      .filter(candidate => candidate.disposition === 'include')
      .map(candidate => candidate.relationshipKey)
      .filter(Boolean)
  )
  const characterCandidateByKey = new Map(
    characterCandidates.map(candidate => [candidate.key, candidate])
  )

  errors.ledgerCharactersMissingFromSnapshot = [...includedCharacterCandidates]
    .filter(key => !characterByKey.has(key))
  errors.snapshotCharactersMissingFromLedger = characters
    .map(character => character.key)
    .filter(key => !includedCharacterCandidates.has(key))
  errors.ledgerRelationshipsMissingFromSnapshot = [...includedRelationshipCandidates]
    .filter(key => !relationshipByKey.has(key))
  errors.snapshotRelationshipsMissingFromLedger = relationships
    .map(relationship => relationship.key)
    .filter(key => !includedRelationshipCandidates.has(key))

  for (const candidate of [...characterCandidates, ...relationshipCandidates]) {
    const candidateIdentifier = candidate.key ?? candidate.relationshipKey
      ?? `${candidate.sourceCharacterKey ?? '?'}:${candidate.targetCharacterKey ?? '?'}`
    if (!candidate.reason?.trim()) {
      errors.candidatesWithoutReasons.push(
        candidateIdentifier
      )
    }
    if (!Array.isArray(candidate.sourceKeys) || candidate.sourceKeys.length === 0) {
      errors.candidatesWithoutSources.push(candidateIdentifier)
    } else {
      const missingSourceKeys = candidate.sourceKeys.filter(key => !sourceKeys.has(key))
      if (missingSourceKeys.length > 0) {
        errors.candidateSourcesMissingFromSnapshot.push({
          candidate: candidateIdentifier,
          sourceKeys: missingSourceKeys
        })
      }
    }
    if (!['include', 'exclude', 'uncertain'].includes(candidate.disposition)) {
      errors.candidatesWithInvalidDisposition.push(candidateIdentifier)
    }
    if (candidate.disposition === 'exclude') excludedCandidates.push(candidate)
    if (candidate.disposition === 'uncertain') uncertainCandidates.push(candidate)
  }

  for (const candidate of relationshipCandidates) {
    const endpoints = [candidate.sourceCharacterKey, candidate.targetCharacterKey]
    const unknownCharacters = endpoints.filter(key => !characterCandidateByKey.has(key))
    if (unknownCharacters.length > 0) {
      errors.relationshipCandidatesWithUnknownCharacters.push({
        candidate: candidate.relationshipKey
          ?? `${candidate.sourceCharacterKey ?? '?'}:${candidate.targetCharacterKey ?? '?'}`,
        characterKeys: unknownCharacters
      })
    }
  }

  const reviewedPairs = new Set(
    relationshipCandidates
      .filter(candidate => (
        typeof candidate.sourceCharacterKey === 'string'
        && typeof candidate.targetCharacterKey === 'string'
      ))
      .map(candidate => pairKey(candidate.sourceCharacterKey, candidate.targetCharacterKey))
  )
  const coreCharacters = characters.filter(character => character.importance === 3)

  for (let left = 0; left < coreCharacters.length; left += 1) {
    for (let right = left + 1; right < coreCharacters.length; right += 1) {
      const key = pairKey(coreCharacters[left].key, coreCharacters[right].key)
      if (!reviewedPairs.has(key)) {
        errors.unreviewedImportanceThreePairs.push([
          coreCharacters[left].key,
          coreCharacters[right].key
        ])
      }
    }
  }

  errors.unreviewedSummaryMentionPairs = unlinkedSummaryMentions
    .filter(item => !reviewedPairs.has(pairKey(item.characterKey, item.mentionedCharacterKey)))
  errors.isolatedCharactersWithoutReview = isolatedCharacters
    .filter(key => characterCandidateByKey.get(key)?.reviewedIsolation !== true)
  errors.lowDegreeCoreCharactersWithoutReview = lowDegreeImportanceThreeCharacters
    .filter(item => characterCandidateByKey.get(item.key)?.reviewedLowDegree !== true)
}

const hasErrors = Object.values(errors).some(items => items.length > 0)
const report = {
  status: hasErrors ? 'failed' : ledger ? 'passed' : 'structural-only',
  ledgerProvided: Boolean(ledger),
  counts: {
    factions: factions.length,
    characters: characters.length,
    relationships: relationships.length,
    sources: sources.length,
    evidence: evidence.length,
    excludedCandidates: excludedCandidates.length,
    uncertainCandidates: uncertainCandidates.length
  },
  errors,
  review: {
    isolatedCharacters,
    lowDegreeImportanceThreeCharacters,
    factionsWithoutRelationships,
    unlinkedSummaryMentions,
    excludedCandidates,
    uncertainCandidates
  }
}

console.log(JSON.stringify(report, null, 2))
if (hasErrors) process.exitCode = 1
