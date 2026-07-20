import { createError, getRouterParam, type H3Event } from 'h3'

export function requireDecodedRouterParam(
  event: H3Event,
  name: string,
  statusMessage: string
): string {
  const rawValue = getRouterParam(event, name)

  if (!rawValue) {
    throw createError({ statusCode: 404, statusMessage })
  }

  try {
    const value = decodeURIComponent(rawValue).trim()
    if (value.length > 0) return value
  } catch {
    // Malformed encodings are indistinguishable from missing public resources.
  }

  throw createError({ statusCode: 404, statusMessage })
}
