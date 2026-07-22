import { defineEventHandler, getRouterParams } from 'h3'

import { getManagedRevisionDiffWithApplicationDatabase } from '../../../../../../features/revisions/revision.service'
import { revisionRouteParamsSchema } from '../../../../../../features/revisions/revision.schema'
import { toAdminHttpError } from '../../../../../../utils/admin-error'
import { requireAdmin } from '../../../../../../utils/require-admin'

export default defineEventHandler(async (event) => {
  try {
    await requireAdmin(event)
    const params = revisionRouteParamsSchema.parse(getRouterParams(event))
    return await getManagedRevisionDiffWithApplicationDatabase({
      workId: params.id,
      revisionId: params.revisionId
    })
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
