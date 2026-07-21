import { computed, ref } from 'vue'

import type {
  ImportPreviewDTO,
  ManagedRevisionDTO,
  RevisionValidationDTO
} from '~/features/admin/content'

interface ApiErrorShape {
  data?: { data?: { code?: string } }
}

function mutationMessage(error: unknown): string {
  const code = (error as ApiErrorShape)?.data?.data?.code
  if (code === 'content_version_conflict') return '草稿已在别处更新。已重新读取，请确认本地内容后重试。'
  if (code === 'base_revision_conflict') return '当前发布版本已经变化，不能用旧草稿覆盖。'
  if (code === 'import_preview_mismatch') return '导入内容与预览不一致，请重新预览。'
  return '操作未完成，请检查内容后重试。'
}

export function useAdminRevision(workId: string, revisionId: string) {
  const endpoint = `/api/admin/works/${encodeURIComponent(workId)}/revisions/${encodeURIComponent(revisionId)}`
  const { data, error, status, refresh } = useFetch<ManagedRevisionDTO>(endpoint, {
    key: `admin-revision:${workId}:${revisionId}`
  })
  const preview = ref<ImportPreviewDTO | null>(null)
  const validation = ref<RevisionValidationDTO | null>(null)
  const mutationPending = ref(false)
  const mutationError = ref('')

  async function mutate<T>(operation: () => Promise<T>): Promise<T | undefined> {
    if (mutationPending.value) return undefined
    mutationPending.value = true
    mutationError.value = ''
    try {
      return await operation()
    } catch (caught) {
      mutationError.value = mutationMessage(caught)
      if ((caught as ApiErrorShape)?.data?.data?.code === 'content_version_conflict') {
        await refresh()
      }
      return undefined
    } finally {
      mutationPending.value = false
    }
  }

  async function requestImportPreview(rawJson: string) {
    const result = await mutate(() => $fetch<ImportPreviewDTO>(`${endpoint}/import/preview`, {
      method: 'POST',
      body: { rawJson }
    }))
    if (result) preview.value = result
  }

  async function commitImport(payload: {
    rawJson: string
    contentVersion: number
    previewHash: string
  }) {
    const result = await mutate(() => $fetch<{ contentVersion: number }>(`${endpoint}/import/commit`, {
      method: 'POST',
      body: payload
    }))
    if (!result || !data.value) return
    data.value.revision.contentVersion = result.contentVersion
    preview.value = null
    validation.value = null
    await refresh()
  }

  async function validate() {
    if (!data.value) return
    const result = await mutate(() => $fetch<RevisionValidationDTO>(`${endpoint}/validate`, {
      method: 'POST',
      body: { contentVersion: data.value?.revision.contentVersion }
    }))
    if (result) validation.value = result
  }

  async function submitReview() {
    if (!data.value) return
    const result = await mutate(() => $fetch<RevisionValidationDTO>(endpoint, {
      method: 'PATCH',
      body: { contentVersion: data.value?.revision.contentVersion, status: 'review' }
    }))
    if (!result || !data.value) return
    validation.value = result
    data.value.revision.status = 'review'
  }

  async function publish(payload: { acknowledgedWarningIds: string[] }) {
    if (!data.value) return
    const result = await mutate(() => $fetch<{ status: 'published' }>(`${endpoint}/publish`, {
      method: 'POST',
      body: {
        contentVersion: data.value?.revision.contentVersion,
        acknowledgedWarningIds: payload.acknowledgedWarningIds
      }
    }))
    if (!result || !data.value) return
    data.value.revision.status = 'published'
    await navigateTo(`/works/${encodeURIComponent(data.value.work.slug)}`)
  }

  return {
    revision: computed(() => data.value ?? null),
    loadError: error,
    loadStatus: status,
    mutationError,
    mutationPending,
    preview,
    validation,
    refresh,
    requestImportPreview,
    commitImport,
    validate,
    submitReview,
    publish
  }
}
