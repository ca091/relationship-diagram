import { defineEventHandler, getRouterParams, setResponseStatus } from 'h3'

import { createNextManagedRevisionWithApplicationDatabase } from '../../../../../features/revisions/revision.service'
import { workRouteParamsSchema } from '../../../../../features/revisions/revision.schema'
import { toAdminHttpError } from '../../../../../utils/admin-error'
import { requireAdmin } from '../../../../../utils/require-admin'

export default defineEventHandler(async (event) => {
  try {
    await requireAdmin(event)
    const params = workRouteParamsSchema.parse(getRouterParams(event))
    const revision = await createNextManagedRevisionWithApplicationDatabase({ workId: params.id })
    setResponseStatus(event, 201)
    return revision
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
