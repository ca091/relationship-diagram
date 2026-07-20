import { createError, defineEventHandler } from 'h3'

import { createCharacterDetailDTO } from '../../../../features/works/public-work.dto'
import { getPublishedGraphBySlug } from '../../../../features/works/public-work.repository'
import { applyRevisionCache, enforceRevisionPrecondition } from '../../../../utils/http-cache'
import { requireDecodedRouterParam } from '../../../../utils/router-params'

export default defineEventHandler(async (event) => {
  const slug = requireDecodedRouterParam(event, 'slug', 'Work not found')
  const key = requireDecodedRouterParam(event, 'key', 'Character not found')
  const graph = await getPublishedGraphBySlug(slug)

  if (!graph) {
    throw createError({ statusCode: 404, statusMessage: 'Work not found' })
  }

  enforceRevisionPrecondition(event, graph.revision.id)

  const character = graph.characters.find(candidate => candidate.key === key)
  if (!character) {
    throw createError({ statusCode: 404, statusMessage: 'Character not found' })
  }

  if (applyRevisionCache(event, graph.revision.id)) return
  return createCharacterDetailDTO(graph, character)
})
