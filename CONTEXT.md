# Relationship Diagram

This context describes source-backed character relationships for one precisely scoped narrative work, with reader-controlled spoiler boundaries and a versioned body of graph knowledge.

## Work Scope

**Work**:
A specific narrative edition or adaptation whose characters and relationships share one ordered sequence of units. Adaptations, editions, seasons, or volumes with materially different sequences or facts are separate Works.
_Avoid_: Title, franchise, snapshot

**Unit**:
The ordered spoiler-progress step of a Work: one episode or one chapter.
_Avoid_: Version, revision

**Progress Boundary**:
The latest Unit a reader or viewer has completed and the boundary at which information must remain spoiler-safe.
_Avoid_: Version, publication state

## Relationship Graph

**Character**:
A person represented in the relationship graph for the selected Work scope.
_Avoid_: Node, actor

**Faction**:
A named group used as a Character's primary affiliation within the selected Work scope.
_Avoid_: Cluster, compound node

**Relationship**:
A source-backed connection between two Characters, with a kind, direction, strength, disclosure point, and optional period of activity.
_Avoid_: Edge, link

**Introduction Unit**:
The first Unit in which a Character appears in the Work.
_Avoid_: Reveal Unit

**Reveal Unit**:
The earliest Unit at which showing a Character or Relationship is spoiler-safe. A Character's Reveal Unit may be later than their Introduction Unit.
_Avoid_: Introduction Unit, Active From

**Active Interval**:
The inclusive range of Units during which a Relationship holds in the story. A missing end means the Relationship remains active through the end of the Work.
_Avoid_: Reveal Unit

## Knowledge and Provenance

**Source**:
An external reference that substantiates facts about Characters or Relationships in a Work.
_Avoid_: Evidence, search result

**Evidence Link**:
An explicit association from a Source to one Character or Relationship claim. It expresses support, not confidence.
_Avoid_: Source, citation text

**Stable Key**:
A durable identity for a Faction, Character, Relationship, or Source across content updates. Display-name or wording changes do not create a new Stable Key.
_Avoid_: Database ID, display name

## Snapshot Lifecycle

**Work Snapshot**:
A complete, self-contained statement of one Work's metadata, graph knowledge, provenance, and optional layout at a point in time. An update supplies a whole Work Snapshot rather than a partial patch.
_Avoid_: Import, draft, patch

**Snapshot Version**:
An immutable, sequentially numbered Work Snapshot retained in a Work's history.
_Avoid_: Revision, release

**Current Snapshot**:
The Snapshot Version that represents the Work's current public truth. There is no separate draft or publication state.
_Avoid_: Published revision, draft

**Public Graph**:
The reader-facing graph derived from the Current Snapshot without research provenance.
_Avoid_: Work Snapshot

**Graph View**:
The visible portion of a Public Graph after applying the spoiler mode, Progress Boundary, filters, and optional Character focus.
_Avoid_: Snapshot, stored graph
