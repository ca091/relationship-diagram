import { ADMIN_WORKSPACE_PATH, safeAdminRedirect } from '~/features/admin/navigation'
import { authClient } from '~/lib/auth-client'

export default defineNuxtRouteMiddleware(async (to) => {
  const { data } = await authClient.useSession(useFetch)
  const isLogin = to.path === '/admin/login'

  if (data.value?.user?.role === 'admin') {
    if (isLogin) return navigateTo(ADMIN_WORKSPACE_PATH)
    return
  }

  if (data.value?.user) return navigateTo('/')

  if (isLogin) return

  const redirect = safeAdminRedirect(to.fullPath)
  return navigateTo({
    path: '/admin/login',
    ...(redirect ? { query: { redirect } } : {})
  })
})
