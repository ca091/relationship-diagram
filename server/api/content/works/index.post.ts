import { defineEventHandler, setResponseStatus } from 'h3'

import { getContentRepository } from '../../../features/content/content.repository'
import { requireContentApiKey } from '../../../utils/content-api-auth'
import { readSnapshotBody, setSnapshotEtag, toContentHttpError } from '../../../utils/content-api-http'

export default defineEventHandler(async (event) => {
  requireContentApiKey(event)
  try {
    const result = await getContentRepository().create(await readSnapshotBody(event))
    setResponseStatus(event, 201)
    setSnapshotEtag(event, result.snapshot.id)
    return { schemaVersion: 1, ...result }
  } catch (error) {
    throw toContentHttpError(error)
  }
})
