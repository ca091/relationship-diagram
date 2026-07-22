<script setup lang="ts">
import type { RevisionHistoryItemDTO } from '~/features/admin/content'

defineProps<{
  workId: string
  currentRevisionId: string
  revisions: RevisionHistoryItemDTO[]
}>()

function statusLabel(revision: RevisionHistoryItemDTO) {
  if (revision.isCurrentPublished) return '当前发布'
  return {
    draft: '编辑中草稿',
    review: '审核中',
    published: '已发布',
    archived: '历史版本'
  }[revision.status]
}
</script>

<template>
  <section class="revision-history" aria-labelledby="revision-history-title">
    <header>
      <p>Version ledger</p>
      <h2 id="revision-history-title">版本记录</h2>
    </header>
    <ol>
      <li
        v-for="item in revisions"
        :key="item.id"
        :class="{ current: item.id === currentRevisionId }"
      >
        <NuxtLink :to="`/admin/works/${workId}/revisions/${item.id}`">
          <strong>v{{ item.version }}</strong>
          <span>{{ statusLabel(item) }}</span>
          <small v-if="item.id === currentRevisionId">正在查看</small>
        </NuxtLink>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.revision-history { border: 1px solid #cbd5e1; background: #fff; }
.revision-history header { padding: 1rem; border-bottom: 1px solid #cbd5e1; }
.revision-history p,
.revision-history h2 { margin: 0; }
.revision-history p { color: #64748b; font: 600 .65rem/1.2 ui-monospace, monospace; text-transform: uppercase; }
.revision-history h2 { margin-top: .25rem; font: 600 1.3rem/1.2 Songti SC, STSong, serif; }
.revision-history ol { margin: 0; padding: 0; list-style: none; }
.revision-history li + li { border-top: 1px solid #e2e8f0; }
.revision-history a { display: grid; grid-template-columns: 3rem 1fr auto; gap: .7rem; padding: .8rem 1rem; color: #172033; text-decoration: none; }
.revision-history li.current { box-shadow: inset 3px 0 #2563eb; background: #eff6ff; }
.revision-history span,
.revision-history small { color: #64748b; font-size: .75rem; }
</style>
