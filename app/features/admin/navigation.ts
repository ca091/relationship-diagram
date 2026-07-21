export const ADMIN_WORKSPACE_PATH = '/admin/works'

export function safeAdminRedirect(value: unknown): string | undefined {
  return typeof value === 'string' && value.startsWith('/admin/')
    ? value
    : undefined
}
