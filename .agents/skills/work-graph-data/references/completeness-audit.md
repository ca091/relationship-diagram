# Semantic Completeness Audit

Schema validation does not prove completeness. It proves that recorded data is well-formed, but it cannot identify a missing character or a relationship that was never proposed. Use this audit before claiming that a snapshot is complete.

Completeness is bounded by the selected work, edition, spoiler boundary, and stated scope. The goal is to account for every source-backed candidate inside that boundary, not to include every named extra or invent edges between people who never meaningfully interact.

## 1. Define the inclusion boundary

Write a one-sentence boundary before research, such as “all characters and relationships that affect the main plot, including the major family, faction, mentorship, romance, alliance, control, and conflict arcs.” Make ambiguous exclusions explicit. A vague “main characters only” boundary makes omissions impossible to audit.

## 2. Build a character candidate ledger

Keep a temporary **character candidate ledger** containing every discovered candidate, not just the characters selected on the first pass. Seed it from:

- the work itself, chapter or episode summaries, official cast or character lists, and reputable academic or reference sources;
- every endpoint named by a candidate relationship;
- aliases, secret identities, renamed characters, family members, mentors, leaders, and recurring opponents;
- full-text or subtitle search when legally and technically available, used only for discovery and timing confirmation.

For each candidate record a proposed stable key, aliases, first appearance, role or faction, source keys, disposition (`include`, `exclude`, or `uncertain`), and a reason. Exclusions such as “mentioned only,” “outside scope,” “adaptation-only,” or “insufficient evidence” remain in the temporary ledger so they are not silently forgotten.

## 3. Build a relationship candidate matrix

Maintain a temporary **relationship candidate matrix**. Record both explicit relationships and meaningful repeated interactions: family, romance, friendship, mentorship, loyalty, control, alliance, rivalry, hostility, betrayal, protection, and identity-dependent relations.

Review these candidate pairs:

1. Every unordered pair of importance-3 characters. Mark the pair included, excluded, or uncertain even when no edge is created.
2. Every pair in the same family, faction, household, or sustained story arc.
3. Every pair found in a source event, direct conversation, rescue, fight, command, reveal, or repeated cooperation.
4. Every pair implied by a character summary. If a summary names another included character, either create a candidate relationship or record why no edge is warranted.
5. Both directions when agency differs, such as control, mentorship, betrayal, unrequited love, or loyalty.

Co-occurrence is a discovery signal, not evidence by itself. Open the source and confirm what the interaction means before assigning a type, direction, strength, or timing.

## 4. Make an event pass by unit

Walk the selected chapters or episodes in order and keep a compact event ledger. Record entrances, identity reveals, family revelations, new alliances, rescues, betrayals, commands, training, separations, conflicts, reconciliations, and relationship endings. Every in-scope event must resolve to included entities and relationships or to a documented exclusion.

This chronological pass catches late reveals and secondary friendships that character-list-first research commonly misses.

## 5. Run structural heuristics

After producing the full snapshot, run:

```bash
node .agents/skills/work-graph-data/scripts/audit-snapshot.mjs \
  <temporary-path>/snapshot.json \
  <temporary-path>/coverage-ledger.json
```

Without a coverage ledger, the result is `structural-only`, never `passed`. With a ledger, the script fails when an included character or relationship lacks evidence, when the ledger and snapshot disagree, when a candidate cites an unknown source, or when an importance-3 or summary-implied pair was never reviewed. It also requires an explicit review flag for isolated characters and low-degree importance-3 characters. It reports items that require human review:

- isolated characters and importance-3 characters with unusually low degree;
- factions whose members have no recorded relationships;
- summaries that mention another included character without any edge between them;
- excluded or uncertain candidates and their reasons.

Warnings are not automatic errors. A deliberately isolated narrator or a source-backed character with no in-scope relationship may be valid, but mark its character candidate with `"reviewedIsolation": true`; similarly, mark a reviewed importance-3 character with degree zero or one with `"reviewedLowDegree": true`. These flags record review, not approval by the script—the reason must still explain the decision.

## Temporary coverage ledger

Keep the ledger beside the generated snapshot and never commit it. Use [example-coverage-ledger.json](../assets/example-coverage-ledger.json) as a structural example. A minimal structure is:

```json
{
  "characterCandidates": [
    {
      "key": "aria",
      "disposition": "include",
      "reason": "Main protagonist",
      "sourceKeys": ["source-book"],
      "reviewedLowDegree": true
    }
  ],
  "relationshipCandidates": [
    {
      "sourceCharacterKey": "aria",
      "targetCharacterKey": "borin",
      "relationshipKey": "aria:friend:borin",
      "disposition": "include",
      "reason": "They explicitly become friends",
      "sourceKeys": ["source-book"]
    }
  ]
}
```

Use a candidate row with `exclude` or `uncertain` when no relationship is created. The reason is required; this is the mechanism that distinguishes a reviewed absence from an accidental omission.

## Update-specific audit

An update still replaces the complete snapshot. Preserve the existing ledger decisions when available. For a targeted correction, re-audit every touched character, its existing one-hop neighbours, all importance-3 characters connected to the same arc, and every passage used as new evidence. Do not add only the reported edge if the same passage exposes another missing in-scope entity or relationship.

## Before-write report

Before writing, report:

- included character and relationship counts;
- excluded and uncertain candidate counts with any material examples;
- isolated and low-degree core characters reviewed;
- evidence coverage and the completeness audit result;
- remaining uncertainty caused by unavailable or conflicting sources.

Never promise mathematical certainty. Say that the snapshot passed the bounded semantic completeness audit and name any unresolved limitations.
