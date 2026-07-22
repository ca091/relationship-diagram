import { sql } from 'drizzle-orm'
import {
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

import type { WorkSnapshotInput } from '../../app/features/graph/work-snapshot.schema'

export const unitTypeEnum = pgEnum('unit_type', ['episode', 'chapter'])

export const works = pgTable('works', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: varchar('slug', { length: 255 }).notNull().unique(),
  title: text('title').notNull(),
  unitType: unitTypeEnum('unit_type').notNull(),
  totalUnits: integer('total_units').notNull(),
  currentSnapshotId: uuid('current_snapshot_id')
    .references((): AnyPgColumn => workSnapshots.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, table => [
  check('works_total_units_positive', sql`${table.totalUnits} > 0`)
])

export const workSnapshots = pgTable('work_snapshots', {
  id: uuid('id').primaryKey().defaultRandom(),
  workId: uuid('work_id').notNull().references(() => works.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  schemaVersion: integer('schema_version').notNull(),
  payload: jsonb('payload').$type<WorkSnapshotInput>().notNull(),
  contentHash: varchar('content_hash', { length: 64 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, table => [
  unique('work_snapshots_work_version_unique').on(table.workId, table.version),
  index('work_snapshots_work_created_idx').on(table.workId, table.createdAt),
  check('work_snapshots_version_positive', sql`${table.version} > 0`),
  check('work_snapshots_schema_version', sql`${table.schemaVersion} = 1`),
  check('work_snapshots_hash_length', sql`char_length(${table.contentHash}) = 64`)
])

export type WorkRow = typeof works.$inferSelect
export type WorkSnapshotRow = typeof workSnapshots.$inferSelect
