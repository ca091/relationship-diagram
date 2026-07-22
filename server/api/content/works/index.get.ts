import { defineEventHandler } from 'h3'

import { getContentRepository } from '../../../features/content/content.repository'
import { requireContentApiKey } from '../../../utils/content-api-auth'
import { toContentHttpError } from '../../../utils/content-api-http'

export default defineEventHandler(async (event) => {
  requireContentApiKey(event)
  try {
    return { schemaVersion: 1, works: await getContentRepository().listWorks() }
  } catch (error) {
    throw toContentHttpError(error)
  }
})
