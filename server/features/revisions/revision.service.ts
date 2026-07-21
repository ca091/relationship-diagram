import { getDatabase, type Database } from '../../database/client'
import {
  ContentVersionConflictError,
  createEmptyManagedWork,
  ImmutableRevisionError,
  RevisionNotFoundError
} from './revision.repository'
import { workCreateSchema, type WorkCreate } from './revision.schema'

export {
  ContentVersionConflictError,
  ImmutableRevisionError,
  RevisionNotFoundError
}

export function createManagedWork(db: Database, input: WorkCreate) {
  return createEmptyManagedWork(db, workCreateSchema.parse(input))
}

export function createManagedWorkWithApplicationDatabase(input: WorkCreate) {
  return createManagedWork(getDatabase(), input)
}
