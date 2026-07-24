# Research and Evidence Policy

## Establish the target

Disambiguate title, creator, medium, release year, edition/adaptation, season or volume, and unit count before collecting relationships. State the selected scope. If sources disagree on chapter/episode boundaries or the user requests an unsupported scope, pause rather than guess.

The user does not need to supply every field in the initial prompt. Resolve omitted details from reliable sources when there is one safe interpretation; ask a focused question only when different interpretations would materially change the snapshot.

## Source selection

Prefer sources in this order:

1. The work itself or an official publisher, author, studio, network, production, or licensed guide.
2. Reputable libraries, archives, museums, academic references, established journalism, or well-edited encyclopedic references.
3. Specialist databases or fan-maintained references only when stronger sources are unavailable; corroborate consequential claims.

Search results are discovery aids, not evidence. Open the page and confirm it supports the claim. Never fabricate or silently repair a URL, title, quote, date, or relationship.

## Recording sources

Use one stable source key per page. Save the canonical HTTP(S) URL, page title, and the actual retrieval time as an ISO 8601 timestamp with offset. Store only short excerpts necessary to identify the supporting passage. Keep each excerpt below both the schema's 1,000-character ceiling and any applicable quotation/copyright limit; paraphrase summaries instead of copying long text.

Exclude credentials, session links, tracking parameters when a canonical URL exists, private data, and irrelevant page content.

## Evidence coverage

Create explicit `evidence` links for every included character and relationship. Reuse a source for several targets only when it genuinely supports each one. Multiple sources may support the same target. Evidence expresses support, not confidence; omit uncertain claims instead of linking a source that does not establish them.

Unit timing is part of the claim. Set `introducedAt`, `revealedAt`, `activeFrom`, and `activeTo` from the selected adaptation and spoiler model. If a source establishes a relationship but not its exact unit, find another source or narrow the assertion—do not invent precision.

## Synthesis boundaries

Keep summaries factual, brief, spoiler-aware, and free of HTML. Distinguish explicitly stated relationships from interpretation. Use `other` only when none of the defined relationship types fits, and explain the relationship with `label` and `summary`.
