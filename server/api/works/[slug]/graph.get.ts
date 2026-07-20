import { createError, defineEventHandler } from 'h3'

import { getPublishedGraphBySlug } from '../../../features/works/public-work.repository'
import { applyRevisionCache } from '../../../utils/http-cache'
import { requireDecodedRouterParam } from '../../../utils/router-params'

export default defineEventHandler(async (event) => {
  const slug = requireDecodedRouterParam(event, 'slug', 'Work not found')
  const graph = await getPublishedGraphBySlug(slug)

  if (!graph) {
    throw createError({ statusCode: 404, statusMessage: 'Work not found' })
  }

  if (applyRevisionCache(event, graph.revision.id)) return
  return graph
})
