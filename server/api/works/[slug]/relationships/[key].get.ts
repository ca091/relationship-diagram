import { createError, defineEventHandler } from 'h3'

import { createRelationshipDetailDTO } from '../../../../features/works/public-work.dto'
import { getPublishedGraphBySlug } from '../../../../features/works/public-work.repository'
import { applyRevisionCache, enforceRevisionPrecondition } from '../../../../utils/http-cache'
import { requireDecodedRouterParam } from '../../../../utils/router-params'

export default defineEventHandler(async (event) => {
  const slug = requireDecodedRouterParam(event, 'slug', 'Work not found')
  const key = requireDecodedRouterParam(event, 'key', 'Relationship not found')
  const graph = await getPublishedGraphBySlug(slug)

  if (!graph) {
    throw createError({ statusCode: 404, statusMessage: 'Work not found' })
  }

  enforceRevisionPrecondition(event, graph.revision.id)

  const relationship = graph.relationships.find(candidate => candidate.key === key)
  if (!relationship) {
    throw createError({ statusCode: 404, statusMessage: 'Relationship not found' })
  }

  if (applyRevisionCache(event, graph.revision.id)) return
  return createRelationshipDetailDTO(graph, relationship)
})
