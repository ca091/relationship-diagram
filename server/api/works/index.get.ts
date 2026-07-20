import { defineEventHandler } from 'h3'

import { listPublishedWorks } from '../../features/works/public-work.repository'
import { setPublicCacheHeaders } from '../../utils/http-cache'

export default defineEventHandler(async (event) => {
  const works = await listPublishedWorks()
  setPublicCacheHeaders(event)

  return {
    schemaVersion: 1 as const,
    works: works.map(work => ({
      id: work.id,
      slug: work.slug,
      title: work.title,
      unitType: work.unitType,
      totalUnits: work.totalUnits,
      revision: {
        id: work.revision.id,
        version: work.revision.version
      }
    }))
  }
})
