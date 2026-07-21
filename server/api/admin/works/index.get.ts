import { defineEventHandler } from 'h3'

import { listManagedWorksWithApplicationDatabase } from '../../../features/revisions/revision.service'
import { toAdminHttpError } from '../../../utils/admin-error'
import { requireAdmin } from '../../../utils/require-admin'

export default defineEventHandler(async (event) => {
  try {
    await requireAdmin(event)
    return { works: await listManagedWorksWithApplicationDatabase() }
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
