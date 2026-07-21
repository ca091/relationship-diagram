import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
  type AnyPgColumn
} from 'drizzle-orm/pg-core'

import type { RelationshipType } from '../../app/features/graph/graph.schema'

export * from './auth-schema'

export const unitTypeEnum = pgEnum('unit_type', ['episode', 'chapter'])
export const revisionStatusEnum = pgEnum('revision_status', [
  'draft',
  'review',
  'published',
  'archived'
])
const relationshipTypes = [
  'family',
  'romance',
  'friend',
  'enemy',
  'mentor',
  'loyalty',
  'control',
  'other'
] as const satisfies readonly RelationshipType[]

export const relationshipTypeEnum = pgEnum('relationship_type', relationshipTypes)
export const layoutModeEnum = pgEnum('layout_mode', ['faction', 'free'])

export const works = pgTable('works', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: varchar('slug', { length: 255 }).notNull().unique(),
  title: text('title').notNull(),
  unitType: unitTypeEnum('unit_type').notNull(),
  totalUnits: integer('total_units').notNull(),
  currentPublishedRevisionId: uuid('current_published_revision_id')
    .references((): AnyPgColumn => workRevisions.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, table => [
  check('works_total_units_positive', sql`${table.totalUnits} > 0`)
])

export const workRevisions = pgTable('work_revisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  workId: uuid('work_id').notNull().references(() => works.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  status: revisionStatusEnum('status').notNull(),
  baseRevisionId: uuid('base_revision_id')
    .references((): AnyPgColumn => workRevisions.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp('published_at', { withTimezone: true })
}, table => [
  unique('work_revisions_work_id_version_unique').on(table.workId, table.version),
  check('work_revisions_version_positive', sql`${table.version} > 0`)
])

export const factions = pgTable('factions', {
  id: uuid('id').primaryKey().defaultRandom(),
  revisionId: uuid('revision_id').notNull()
    .references(() => workRevisions.id, { onDelete: 'cascade' }),
  stableKey: varchar('stable_key', { length: 255 }).notNull(),
  name: text('name').notNull(),
  description: text('description'),
  sortOrder: integer('sort_order').notNull()
}, table => [
  unique('factions_revision_id_stable_key_unique').on(table.revisionId, table.stableKey)
])

export const characters = pgTable('characters', {
  id: uuid('id').primaryKey().defaultRandom(),
  revisionId: uuid('revision_id').notNull()
    .references(() => workRevisions.id, { onDelete: 'cascade' }),
  stableKey: varchar('stable_key', { length: 255 }).notNull(),
  name: text('name').notNull(),
  aliases: jsonb('aliases').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  summary: text('summary').notNull(),
  avatarUrl: text('avatar_url'),
  factionKey: varchar('faction_key', { length: 255 }),
  importance: integer('importance').notNull(),
  introducedAt: integer('introduced_at').notNull(),
  revealedAt: integer('revealed_at').notNull(),
  sortOrder: integer('sort_order').notNull()
}, table => [
  unique('characters_revision_id_stable_key_unique').on(table.revisionId, table.stableKey),
  check('characters_importance_range', sql`${table.importance} between 1 and 3`),
  check('characters_introduced_at_positive', sql`${table.introducedAt} > 0`),
  check('characters_revealed_at_positive', sql`${table.revealedAt} > 0`)
])

export const relationships = pgTable('relationships', {
  id: uuid('id').primaryKey().defaultRandom(),
  revisionId: uuid('revision_id').notNull()
    .references(() => workRevisions.id, { onDelete: 'cascade' }),
  stableKey: varchar('stable_key', { length: 255 }).notNull(),
  sourceKey: varchar('source_key', { length: 255 }).notNull(),
  targetKey: varchar('target_key', { length: 255 }).notNull(),
  type: relationshipTypeEnum('type').notNull(),
  label: text('label').notNull(),
  directed: boolean('directed').notNull(),
  strength: integer('strength').notNull(),
  activeFrom: integer('active_from').notNull(),
  activeTo: integer('active_to'),
  revealedAt: integer('revealed_at').notNull(),
  summary: text('summary'),
  sortOrder: integer('sort_order').notNull()
}, table => [
  unique('relationships_revision_id_stable_key_unique').on(table.revisionId, table.stableKey),
  check('relationships_strength_range', sql`${table.strength} between 1 and 3`),
  check('relationships_active_from_positive', sql`${table.activeFrom} > 0`),
  check('relationships_active_to_positive', sql`${table.activeTo} is null or ${table.activeTo} > 0`),
  check('relationships_active_range', sql`${table.activeTo} is null or ${table.activeTo} >= ${table.activeFrom}`),
  check('relationships_revealed_at_positive', sql`${table.revealedAt} > 0`)
])

export type GraphPositions = Record<string, { x: number, y: number }>

export const graphLayouts = pgTable('graph_layouts', {
  id: uuid('id').primaryKey().defaultRandom(),
  revisionId: uuid('revision_id').notNull()
    .references(() => workRevisions.id, { onDelete: 'cascade' }),
  mode: layoutModeEnum('mode').notNull(),
  positions: jsonb('positions').$type<GraphPositions>().notNull()
}, table => [
  unique('graph_layouts_revision_id_mode_unique').on(table.revisionId, table.mode)
])

export const rateLimitBuckets = pgTable('rate_limit_buckets', {
  bucketKey: varchar('bucket_key', { length: 255 }).notNull(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  requestCount: integer('request_count').notNull()
}, table => [
  index('rate_limit_buckets_window_start_idx').on(table.windowStart),
  unique('rate_limit_buckets_key_window_unique').on(table.bucketKey, table.windowStart),
  check('rate_limit_buckets_request_count_positive', sql`${table.requestCount} > 0`)
])

export type WorkRow = typeof works.$inferSelect
export type WorkRevisionRow = typeof workRevisions.$inferSelect
export type FactionRow = typeof factions.$inferSelect
export type CharacterRow = typeof characters.$inferSelect
export type RelationshipRow = typeof relationships.$inferSelect
export type GraphLayoutRow = typeof graphLayouts.$inferSelect
export type RateLimitBucketRow = typeof rateLimitBuckets.$inferSelect
