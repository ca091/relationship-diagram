import { createError, defineEventHandler, setHeader } from 'h3'
import { readingRepository } from '../../../features/reading/reading.repository'
import { requireDecodedRouterParam } from '../../../utils/router-params'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  const slug = requireDecodedRouterParam(event, 'slug', 'Reading work not found')
  const directory = await readingRepository().getDirectory(slug)
  if (!directory) throw createError({ statusCode: 404, statusMessage: 'Reading work not found' })
  return directory
})
