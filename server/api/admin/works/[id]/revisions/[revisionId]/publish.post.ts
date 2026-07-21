import { defineEventHandler, getRouterParams, readBody } from 'h3'

import { publishManagedRevisionWithApplicationDatabase } from '../../../../../../features/revisions/revision.service'
import {
  publishRevisionBodySchema,
  revisionRouteParamsSchema
} from '../../../../../../features/revisions/revision.schema'
import { enforceAdminRateLimit } from '../../../../../../utils/admin-rate-limit'
import { toAdminHttpError } from '../../../../../../utils/admin-error'
import { requireAdmin } from '../../../../../../utils/require-admin'

export default defineEventHandler(async (event) => {
  try {
    const session = await requireAdmin(event)
    await enforceAdminRateLimit(event, session.user.id, 'publish')
    const params = revisionRouteParamsSchema.parse(getRouterParams(event))
    const body = publishRevisionBodySchema.parse(await readBody(event))
    return await publishManagedRevisionWithApplicationDatabase({
      workId: params.id,
      revisionId: params.revisionId,
      ...body
    })
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
