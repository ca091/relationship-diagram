import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'

import {
  createError,
  defineEventHandler,
  getMethod,
  getRequestIP,
  getRequestURL,
  setResponseHeader
} from 'h3'

import { consumeRateLimit } from '../utils/rate-limit'

const SIGN_IN_PATH = '/api/auth/sign-in/email'
const SIGN_IN_LIMIT = 5
const SIGN_IN_WINDOW_SECONDS = 60

export interface AuthRateLimitEnvironment {
  [key: string]: string | undefined
  AUTH_TRUST_X_FORWARDED_FOR?: string
  NODE_ENV?: string
}

type RequestIpReader = typeof getRequestIP

function normalizeClientAddress(address: string | undefined): string | undefined {
  const normalized = address?.trim().toLowerCase()
  if (!normalized) return undefined

  const mappedSuffix = normalized.startsWith('::ffff:') ? normalized.slice(7) : undefined
  const candidate = mappedSuffix && isIP(mappedSuffix) === 4 ? mappedSuffix : normalized
  const version = isIP(candidate)
  if (version === 0) return undefined
  if (version === 4) return candidate

  return new URL(`http://[${candidate}]/`).hostname.slice(1, -1)
}

export function resolveRateLimitClientAddress(
  event: Parameters<RequestIpReader>[0],
  environment: AuthRateLimitEnvironment = process.env,
  readRequestIP: RequestIpReader = getRequestIP
): string {
  const address = normalizeClientAddress(readRequestIP(event, {
    xForwardedFor: environment.AUTH_TRUST_X_FORWARDED_FOR === 'true'
  }))

  if (!address
    && environment.NODE_ENV === 'development'
    && environment.AUTH_TRUST_X_FORWARDED_FOR !== 'true') {
    return '127.0.0.1'
  }

  if (!address) {
    throw createError({ statusCode: 503, statusMessage: 'Client address unavailable' })
  }

  return address
}

function rateLimitKey(address: string): string {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw createError({ statusCode: 500, statusMessage: 'Authentication is not configured' })

  const digest = createHmac('sha256', secret).update(address).digest('hex')
  return `auth-sign-in:${digest}`
}

export default defineEventHandler(async (event) => {
  if (getMethod(event) !== 'POST' || getRequestURL(event).pathname !== SIGN_IN_PATH) return

  const address = resolveRateLimitClientAddress(event)
  const result = await consumeRateLimit({
    key: rateLimitKey(address),
    limit: SIGN_IN_LIMIT,
    windowSeconds: SIGN_IN_WINDOW_SECONDS
  })

  if (!result.allowed) {
    setResponseHeader(event, 'Retry-After', result.retryAfterSeconds)
    throw createError({ statusCode: 429, statusMessage: 'Too Many Requests' })
  }
})
