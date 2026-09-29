import { createError, defineEventHandler, setHeader } from 'h3'
import { readingRepository } from '../../../../features/reading/reading.repository'
import { requireDecodedRouterParam } from '../../../../utils/router-params'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const slug = requireDecodedRouterParam(event, 'slug', 'Reading work not found')
  const id = requireDecodedRouterParam(event, 'id', 'Chapter not found')
  const chapter = await readingRepository().getChapter(slug, id)
  if (!chapter) throw createError({ statusCode: 404, statusMessage: 'Chapter not found' })
  return chapter
})
