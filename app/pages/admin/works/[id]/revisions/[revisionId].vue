<script setup lang="ts">
import ImportPreview from '~/components/admin/import/ImportPreview.vue'
import PublishChecklist from '~/components/admin/PublishChecklist.vue'
import RevisionDiff from '~/components/admin/RevisionDiff.vue'
import RevisionHistory from '~/components/admin/RevisionHistory.vue'
import type { RevisionDiffDTO, RevisionHistoryItemDTO } from '~/features/admin/content'

definePageMeta({ middleware: 'admin' })

const route = useRoute()
const workId = String(route.params.id)
const revisionId = String(route.params.revisionId)
const {
  revision,
  loadError,
  loadStatus,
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
} = useAdminRevision(workId, revisionId)

const historyEndpoint = `/api/admin/works/${encodeURIComponent(workId)}/revisions`
const diffEndpoint = `${historyEndpoint}/${encodeURIComponent(revisionId)}/diff`
const { data: historyData, refresh: refreshHistory } = await useFetch<{
  revisions: RevisionHistoryItemDTO[]
}>(historyEndpoint, { key: `admin-revision-history:${workId}` })
const { data: diffData, refresh: refreshDiff } = await useFetch<RevisionDiffDTO>(diffEndpoint, {
  key: `admin-revision-diff:${workId}:${revisionId}`
})
const history = computed(() => historyData.value?.revisions ?? [])
const baseVersion = computed(() => {
  const baseId = diffData.value?.baseRevisionId
  return history.value.find(item => item.id === baseId)?.version ?? null
})

watch(
  () => [revision.value?.revision.contentVersion, revision.value?.revision.status],
  async () => {
    await Promise.all([refreshDiff(), refreshHistory()])
  }
)

const statusLabel = computed(() => ({
  draft: '编辑中草稿',
  review: '审核中',
  published: '当前发布',
  archived: '历史版本'
}[revision.value?.revision.status ?? 'draft']))
</script>

<template>
  <main class="revision-page">
    <div v-if="loadStatus === 'pending'" class="workspace-state">正在打开版本工作台…</div>
    <div v-else-if="loadError || !revision" class="workspace-state" role="alert">
      <strong>版本工作台无法读取</strong>
      <button type="button" @click="refresh()">重新读取</button>
    </div>

    <template v-else>
      <header class="revision-heading">
        <div>
          <NuxtLink to="/admin/works">← 作品档案</NuxtLink>
          <p>{{ statusLabel }} · v{{ revision.revision.version }}</p>
          <h1>{{ revision.work.title }}</h1>
        </div>
        <dl>
          <div><dt>版本</dt><dd>v{{ revision.revision.version }}</dd></div>
          <div><dt>内容锁</dt><dd>#{{ revision.revision.contentVersion }}</dd></div>
          <div><dt>状态</dt><dd>{{ statusLabel }}</dd></div>
        </dl>
      </header>

      <p v-if="mutationError" class="mutation-error" role="alert">{{ mutationError }}</p>

      <div class="workspace-grid">
        <div class="workspace-main">
          <div v-if="revision.revision.status === 'published' || revision.revision.status === 'archived'" class="read-only-note">
            这个版本已经锁定，内容不可再修改。可查看差异和版本内容，修改请从当前发布创建新草稿。
          </div>
          <ImportPreview
            v-else
            :preview="preview"
            :pending="mutationPending"
            @preview="requestImportPreview"
            @commit="commitImport"
          />
          <RevisionDiff
            v-if="diffData"
            :base-version="baseVersion"
            :diff="diffData.diff"
          />
        </div>
        <aside class="workspace-aside">
          <PublishChecklist
            v-if="revision.revision.status === 'draft' || revision.revision.status === 'review'"
            :revision-status="revision.revision.status"
            :revision-version="revision.revision.version"
            :content-version="revision.revision.contentVersion"
            :validation="validation"
            :pending="mutationPending"
            @validate="validate"
            @submit-review="submitReview"
            @publish="publish"
          />
          <RevisionHistory
            :work-id="workId"
            :current-revision-id="revisionId"
            :revisions="history"
          />
        </aside>
      </div>
    </template>
  </main>
</template>

<style scoped>
.revision-page { color: #172033; }
.workspace-state { display: grid; gap: .7rem; min-height: 55vh; place-content: center; }
.workspace-state button { width: fit-content; }
.revision-heading {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 2rem;
  padding: clamp(2rem, 6vw, 4.5rem) 0 1.5rem;
  border-bottom: 1px solid #172033;
}
.revision-heading a { color: #475569; font-size: .8rem; }
.revision-heading p,
.revision-heading h1 { margin: 0; }
.revision-heading p { margin-top: 1.2rem; color: #2563eb; font: 700 .7rem/1.3 ui-monospace, SFMono-Regular, Menlo, monospace; text-transform: uppercase; }
.revision-heading h1 { margin-top: .45rem; font: 600 clamp(2.4rem, 6vw, 4.8rem)/1 Songti SC, STSong, serif; }
.revision-heading dl { display: grid; grid-template-columns: repeat(3, minmax(5rem, 1fr)); gap: 1px; margin: 0; background: #cbd5e1; }
.revision-heading dl div { padding: .7rem; background: #f7f9fc; }
.revision-heading dt { color: #64748b; font: .65rem/1.2 ui-monospace, SFMono-Regular, Menlo, monospace; }
.revision-heading dd { margin: .3rem 0 0; font-size: .82rem; font-weight: 700; }
.workspace-grid { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(18rem, .75fr); gap: 2rem; padding-top: 2rem; }
.workspace-main,
.workspace-aside { display: grid; align-self: start; gap: 1rem; }
.workspace-aside > :first-child:not(:last-child) { padding: 1.25rem; border: 1px solid #cbd5e1; background: #fff; }
.mutation-error,
.read-only-note { padding: .8rem 1rem; border-left: 3px solid #be123c; color: #881337; background: #fff1f2; }
.read-only-note { border-color: #2563eb; color: #1e3a8a; background: #eff6ff; }
@media (max-width: 52rem) {
  .revision-heading { align-items: stretch; flex-direction: column; }
  .revision-heading dl { width: 100%; }
  .workspace-grid { grid-template-columns: 1fr; }
}
</style>
