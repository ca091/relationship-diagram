import { defineEventHandler, toWebRequest } from 'h3'

import { auth } from '../../auth/auth'

export default defineEventHandler((event) => {
  return auth.handler(toWebRequest(event))
})
