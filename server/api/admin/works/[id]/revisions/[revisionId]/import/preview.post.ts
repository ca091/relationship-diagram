import { defineEventHandler, getRouterParams, readBody } from 'h3'

import { importPreviewBodySchema } from '../../../../../../../features/import/import.schema'
import { previewImportWithApplicationDatabase } from '../../../../../../../features/import/import.service'
import { revisionRouteParamsSchema } from '../../../../../../../features/revisions/revision.schema'
import { enforceAdminRateLimit } from '../../../../../../../utils/admin-rate-limit'
import { toAdminHttpError } from '../../../../../../../utils/admin-error'
import { requireAdmin } from '../../../../../../../utils/require-admin'

export default defineEventHandler(async (event) => {
  try {
    const session = await requireAdmin(event)
    await enforceAdminRateLimit(event, session.user.id, 'import')
    const params = revisionRouteParamsSchema.parse(getRouterParams(event))
    const body = importPreviewBodySchema.parse(await readBody(event))
    return await previewImportWithApplicationDatabase({
      workId: params.id,
      revisionId: params.revisionId,
      rawJson: body.rawJson
    })
  } catch (error) {
    throw toAdminHttpError(error)
  }
})
