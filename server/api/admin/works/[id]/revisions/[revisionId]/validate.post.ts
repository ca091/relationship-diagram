import { defineEventHandler, getRouterParams, readBody } from 'h3'

import { validateManagedRevisionWithApplicationDatabase } from '../../../../../../features/revisions/revision.service'
import {
  revisionRouteParamsSchema,
  versionedMutationSchema
} from '../../../../../../features/revisions/revision.schema'
import { enforceAdminRateLimit } from '../../../../../../utils/admin-rate-limit'
import { toAdminHttpError } from '../../../../../../utils/admin-error'
import { requireAdmin } from '../../../../../../utils/require-admin'

export default defineEventHandler(async (event) => {
  try {
    const session = await requireAdmin(event)
    await enforceAdminRateLimit(event, session.user.id, 'validate')
    const params = revisionRouteParamsSchema.parse(getRouterParams(event))
    const body = versionedMutationSchema.parse(await readBody(event))
    return await validateManagedRevisionWithApplicationDatabase({
      workId: params.id,
      revisionId: params.revisionId,
      contentVersion: body.contentVersion
    })
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
