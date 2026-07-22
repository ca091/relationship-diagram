import { defineEventHandler } from 'h3'

import { getContentRepository } from '../../../features/content/content.repository'
import { requireContentApiKey } from '../../../utils/content-api-auth'
import {
  readSnapshotBody,
  requireContentWorkId,
  requireExactSnapshotId,
  setSnapshotEtag,
  toContentHttpError
} from '../../../utils/content-api-http'

export default defineEventHandler(async (event) => {
  requireContentApiKey(event)
  try {
    const workId = requireContentWorkId(event)
    const expectedSnapshotId = requireExactSnapshotId(event)
    const result = await getContentRepository().replace(
      workId,
      expectedSnapshotId,
      await readSnapshotBody(event)
    )
    setSnapshotEtag(event, result.snapshot.id)
    return { schemaVersion: 1, ...result }
  } catch (error) {
    throw toContentHttpError(error)
  }
})
