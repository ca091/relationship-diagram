import { defineEventHandler, setHeader } from 'h3'
import { readingRepository } from '../../features/reading/reading.repository'
import { readingCatalogueSchema } from '../../../app/features/reading/reading.schema'

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  return readingCatalogueSchema.parse({ schemaVersion: 1, works: await readingRepository().listWorks() })
})
