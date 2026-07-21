import { defineEventHandler, readBody, setResponseStatus } from 'h3'

import { createManagedWorkWithApplicationDatabase } from '../../../features/revisions/revision.service'
import { workCreateSchema } from '../../../features/revisions/revision.schema'
import { toAdminHttpError } from '../../../utils/admin-error'
import { requireAdmin } from '../../../utils/require-admin'

export default defineEventHandler(async (event) => {
  try {
    await requireAdmin(event)
    const body = workCreateSchema.parse(await readBody(event))
    const created = await createManagedWorkWithApplicationDatabase(body)
    setResponseStatus(event, 201)
    return created
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
