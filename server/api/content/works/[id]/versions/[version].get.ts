import { defineEventHandler } from 'h3'

import { getContentRepository } from '../../../../../features/content/content.repository'
import { requireContentApiKey } from '../../../../../utils/content-api-auth'
import {
  requireContentVersion,
  requireContentWorkId,
  setSnapshotEtag,
  toContentHttpError
} from '../../../../../utils/content-api-http'

export default defineEventHandler(async (event) => {
  requireContentApiKey(event)
  try {
    const result = await getContentRepository().getVersion(
      requireContentWorkId(event),
      requireContentVersion(event)
    )
    setSnapshotEtag(event, result.snapshot.id)
    return { schemaVersion: 1, ...result }
  } catch (error) {
    throw toContentHttpError(error)
  }
})
