import { defineEventHandler, sendNoContent } from 'h3'

import { getContentRepository } from '../../../features/content/content.repository'
import { requireContentApiKey } from '../../../utils/content-api-auth'
import {
  requireConfirmedSlug,
  requireContentWorkId,
  requireExactSnapshotId,
  toContentHttpError
} from '../../../utils/content-api-http'

export default defineEventHandler(async (event) => {
  requireContentApiKey(event)
  try {
    await getContentRepository().delete(
      requireContentWorkId(event),
      requireExactSnapshotId(event),
      requireConfirmedSlug(event)
    )
    return sendNoContent(event, 204)
  } catch (error) {
    throw toContentHttpError(error)
  }
})
