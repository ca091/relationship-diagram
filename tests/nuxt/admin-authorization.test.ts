import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import type { H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { safeAdminRedirect } from '../../app/features/admin/navigation'
import adminMiddleware from '../../app/middleware/admin'
import AdminLoginPage from '../../app/pages/admin/login.vue'
import { requireAdmin } from '../../server/utils/require-admin'

const testState = vi.hoisted(() => ({
  currentRoute: { query: {} as Record<string, string> },
  getClientSession: vi.fn(),
  getSession: vi.fn(),
  navigateTo: vi.fn(),
  signInEmail: vi.fn()
}))

vi.mock('../../server/auth/auth', () => ({
  auth: { api: { getSession: testState.getSession } }
}))

vi.mock('../../app/lib/auth-client', () => ({
  authClient: {
    signIn: { email: testState.signInEmail },
    useSession: vi.fn()
  }
}))

mockNuxtImport('navigateTo', () => testState.navigateTo)
mockNuxtImport('useRoute', () => () => testState.currentRoute)

function makeEvent() {
  return { headers: new Headers() } as H3Event
}

describe('requireAdmin', () => {
  it('rejects an anonymous request with 401', async () => {
    testState.getSession.mockResolvedValueOnce(null)

    await expect(requireAdmin(makeEvent())).rejects.toMatchObject({ statusCode: 401 })
  })

  it('rejects a non-admin session with 403', async () => {
    testState.getSession.mockResolvedValueOnce({
      user: { id: 'user-1', role: 'user' },
      session: { id: 'session-1' }
    })

    await expect(requireAdmin(makeEvent())).rejects.toMatchObject({ statusCode: 403 })
  })

  it('returns an administrator session and forwards the event headers', async () => {
    const session = {
      user: { id: 'admin-1', role: 'admin' },
      session: { id: 'session-1' }
    }
    const event = makeEvent()
    testState.getSession.mockResolvedValueOnce(session)

    await expect(requireAdmin(event)).resolves.toBe(session)
    expect(testState.getSession).toHaveBeenCalledWith({ headers: event.headers })
  })
})

describe('administrator navigation', () => {
  beforeEach(() => {
    testState.navigateTo.mockReset()
    testState.getClientSession.mockReset()
    testState.getClientSession.mockResolvedValue(null)
    vi.stubGlobal('$fetch', testState.getClientSession)
  })

  it('accepts only internal administrator redirect targets', () => {
    expect(safeAdminRedirect('/admin/works/one?tab=people')).toBe('/admin/works/one?tab=people')
    expect(safeAdminRedirect('/works/one')).toBeUndefined()
    expect(safeAdminRedirect('//example.com/admin/works')).toBeUndefined()
    expect(safeAdminRedirect(['/admin/works'])).toBeUndefined()
  })

  it('redirects an anonymous admin route and preserves its safe full path', async () => {
    await adminMiddleware({
      path: '/admin/works',
      fullPath: '/admin/works?status=draft'
    } as never, {} as never)

    expect(testState.navigateTo).toHaveBeenCalledWith({
      path: '/admin/login',
      query: { redirect: '/admin/works?status=draft' }
    })
  })

  it('keeps login public and sends an authenticated user to the workspace', async () => {
    await adminMiddleware({ path: '/admin/login', fullPath: '/admin/login' } as never, {} as never)
    expect(testState.navigateTo).not.toHaveBeenCalled()

    testState.getClientSession.mockResolvedValueOnce({ user: { id: 'admin-1', role: 'admin' } })
    await adminMiddleware({ path: '/admin/login', fullPath: '/admin/login' } as never, {} as never)
    expect(testState.navigateTo).toHaveBeenCalledWith('/admin/works')
  })

  it('sends an authenticated non-admin to the public home page', async () => {
    testState.getClientSession.mockResolvedValue({ user: { id: 'user-1', role: 'user' } })

    await adminMiddleware({ path: '/admin/works', fullPath: '/admin/works' } as never, {} as never)
    await adminMiddleware({ path: '/admin/login', fullPath: '/admin/login' } as never, {} as never)

    expect(testState.navigateTo).toHaveBeenNthCalledWith(1, '/')
    expect(testState.navigateTo).toHaveBeenNthCalledWith(2, '/')
    expect(testState.navigateTo).not.toHaveBeenCalledWith('/admin/works')
  })

  it('reads a fresh session after anonymous state changes', async () => {
    testState.getClientSession
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ user: { id: 'admin-1', role: 'admin' } })

    await adminMiddleware({ path: '/admin/works', fullPath: '/admin/works' } as never, {} as never)
    testState.navigateTo.mockClear()
    await adminMiddleware({ path: '/admin/works', fullPath: '/admin/works' } as never, {} as never)

    expect(testState.getClientSession).toHaveBeenCalledTimes(2)
    expect(testState.navigateTo).not.toHaveBeenCalled()
  })
})

describe('administrator login page', () => {
  beforeEach(() => {
    testState.currentRoute.query = {}
    testState.navigateTo.mockReset()
    testState.signInEmail.mockReset()
  })

  async function mountAndFill() {
    const wrapper = await mountSuspended(AdminLoginPage)
    await wrapper.get('input[type="email"]').setValue('admin@example.com')
    await wrapper.get('input[type="password"]').setValue('secret-password')
    return wrapper
  }

  it('uses POST as the safe pre-hydration form fallback', async () => {
    const wrapper = await mountSuspended(AdminLoginPage)

    expect(wrapper.get('form').attributes('method')).toBe('post')
  })

  it('shows one generic alert for failed credentials', async () => {
    testState.signInEmail.mockResolvedValueOnce({ error: { status: 401 } })
    const wrapper = await mountAndFill()

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('无法登录，请检查凭据后重试。')
    expect(wrapper.text()).not.toContain('账户不存在')
  })

  it('shows an actionable generic message when sign-in is rate limited', async () => {
    testState.signInEmail.mockResolvedValueOnce({ error: { status: 429 } })
    const wrapper = await mountAndFill()

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBe('请求过于频繁，请稍后再试。')
  })

  it('prevents duplicate submission while authentication is pending', async () => {
    let resolveSignIn: ((value: { error: null }) => void) | undefined
    testState.signInEmail.mockReturnValueOnce(new Promise(resolve => {
      resolveSignIn = resolve
    }))
    const wrapper = await mountAndFill()

    await wrapper.get('form').trigger('submit')
    await wrapper.get('form').trigger('submit')

    expect(testState.signInEmail).toHaveBeenCalledTimes(1)
    expect(wrapper.get('button[type="submit"]').attributes('disabled')).toBeDefined()
    resolveSignIn?.({ error: null })
    await flushPromises()
  })

  it('navigates only to a validated internal redirect after success', async () => {
    testState.currentRoute.query = { redirect: '/admin/works/one?tab=relationships' }
    testState.signInEmail.mockResolvedValueOnce({ error: null })
    const wrapper = await mountAndFill()

    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(testState.navigateTo).toHaveBeenCalledWith('/admin/works/one?tab=relationships')

    testState.currentRoute.query = { redirect: 'https://example.com/admin/works' }
    testState.signInEmail.mockResolvedValueOnce({ error: null })
    const secondWrapper = await mountAndFill()
    await secondWrapper.get('form').trigger('submit')
    await flushPromises()
    expect(testState.navigateTo).toHaveBeenLastCalledWith('/admin/works')
  })
})
