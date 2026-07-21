import { defineEventHandler, getRouterParams, readBody } from 'h3'

import {
  returnManagedRevisionToDraftWithApplicationDatabase,
  submitManagedRevisionForReviewWithApplicationDatabase
} from '../../../../../features/revisions/revision.service'
import {
  revisionRouteParamsSchema,
  revisionStatusUpdateBodySchema
} from '../../../../../features/revisions/revision.schema'
import { toAdminHttpError } from '../../../../../utils/admin-error'
import { requireAdmin } from '../../../../../utils/require-admin'

export default defineEventHandler(async (event) => {
  try {
    await requireAdmin(event)
    const params = revisionRouteParamsSchema.parse(getRouterParams(event))
    const body = revisionStatusUpdateBodySchema.parse(await readBody(event))
    const input = {
      workId: params.id,
      revisionId: params.revisionId,
      contentVersion: body.contentVersion
    }
    return body.status === 'review'
      ? await submitManagedRevisionForReviewWithApplicationDatabase(input)
      : await returnManagedRevisionToDraftWithApplicationDatabase(input)
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
