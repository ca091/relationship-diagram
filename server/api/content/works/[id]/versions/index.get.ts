import { defineEventHandler } from 'h3'

import { getContentRepository } from '../../../../../features/content/content.repository'
import { requireContentApiKey } from '../../../../../utils/content-api-auth'
import { requireContentWorkId, toContentHttpError } from '../../../../../utils/content-api-http'

export default defineEventHandler(async (event) => {
  requireContentApiKey(event)
  try {
    return {
      schemaVersion: 1,
      versions: await getContentRepository().listVersions(requireContentWorkId(event))
    }
  } catch (error) {
    throw toContentHttpError(error)
  }
})
