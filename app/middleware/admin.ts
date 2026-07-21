import { ADMIN_WORKSPACE_PATH, safeAdminRedirect } from '~/features/admin/navigation'

interface AdminSession {
  user?: {
    role?: string | null
  }
}

export default defineNuxtRouteMiddleware(async (to) => {
  const fetchOptions = import.meta.server
    ? { headers: useRequestHeaders(['cookie']) }
    : undefined
  const session = await $fetch<AdminSession | null>('/api/auth/get-session', fetchOptions)
    .catch(() => null)
  const isLogin = to.path === '/admin/login'

  if (session?.user?.role === 'admin') {
    if (isLogin) return navigateTo(ADMIN_WORKSPACE_PATH)
    return
  }

  if (session?.user) return navigateTo('/')

  if (isLogin) return

  const redirect = safeAdminRedirect(to.fullPath)
  return navigateTo({
    path: '/admin/login',
    ...(redirect ? { query: { redirect } } : {})
  })
})
