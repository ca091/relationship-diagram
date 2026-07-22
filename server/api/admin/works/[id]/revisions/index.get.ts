import { defineEventHandler, getRouterParams } from 'h3'

import { listManagedRevisionsWithApplicationDatabase } from '../../../../../features/revisions/revision.service'
import { workRouteParamsSchema } from '../../../../../features/revisions/revision.schema'
import { toAdminHttpError } from '../../../../../utils/admin-error'
import { requireAdmin } from '../../../../../utils/require-admin'

export default defineEventHandler(async (event) => {
  try {
    await requireAdmin(event)
    const params = workRouteParamsSchema.parse(getRouterParams(event))
    return {
      revisions: await listManagedRevisionsWithApplicationDatabase({ workId: params.id })
    }
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
