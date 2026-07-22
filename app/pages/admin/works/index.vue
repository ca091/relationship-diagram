<script setup lang="ts">
import type { ManagedWorkSummaryDTO } from '~/features/admin/content'

definePageMeta({ middleware: 'admin' })

const { data, error, status, refresh } = await useFetch<{ works: ManagedWorkSummaryDTO[] }>(
  '/api/admin/works',
  { key: 'admin-work-catalogue' }
)
const works = computed(() => data.value?.works ?? [])
const creatingRevisionFor = ref<string | null>(null)
const createRevisionError = ref('')
const hydrated = ref(false)

onMounted(() => {
  hydrated.value = true
})

function unitName(unitType: 'episode' | 'chapter') {
  return unitType === 'episode' ? '集' : '章'
}

async function createNextRevision(workId: string) {
  if (creatingRevisionFor.value) return
  creatingRevisionFor.value = workId
  createRevisionError.value = ''
  try {
    const created = await $fetch<{ workId: string, revisionId: string }>(
      `/api/admin/works/${encodeURIComponent(workId)}/revisions`,
      { method: 'POST' }
    )
    await navigateTo(`/admin/works/${created.workId}/revisions/${created.revisionId}`)
  } catch {
    createRevisionError.value = '新版本草稿创建失败，请刷新后重试。'
    await refresh()
  } finally {
    creatingRevisionFor.value = null
  }
}
</script>

<template>
  <main class="admin-catalogue">
    <header class="admin-heading">
      <div>
        <p>内容运营台 · Archive operations</p>
        <h1>作品档案</h1>
        <span>每部作品保留一条线性版本轨道：一个当前发布，最多一个编辑中草稿。</span>
      </div>
      <NuxtLink data-create-work class="create-link" to="/admin/works/new">
        <UIcon name="i-lucide-plus" aria-hidden="true" />
        新建作品档案
      </NuxtLink>
    </header>

    <section class="work-index" aria-labelledby="work-index-title">
      <div class="index-label">
        <h2 id="work-index-title">受管作品</h2>
        <span>{{ works.length }} 部</span>
      </div>

      <div v-if="status === 'pending'" class="state-sheet">正在读取作品档案…</div>
      <div v-else-if="error" class="state-sheet" role="alert">
        <strong>作品档案读取失败</strong>
        <span>检查服务状态后重新读取。</span>
        <button type="button" @click="refresh()">重新读取</button>
      </div>
      <div v-else-if="works.length === 0" class="state-sheet">
        <strong>还没有作品档案</strong>
        <span>先创建一个空的 V1 草稿，再导入完整内容。</span>
        <NuxtLink data-create-work to="/admin/works/new">创建第一部作品 →</NuxtLink>
      </div>

      <p v-if="createRevisionError" class="catalogue-error" role="alert">
        {{ createRevisionError }}
      </p>

      <ol v-else class="work-list">
        <li v-for="work in works" :key="work.id">
          <div class="work-title">
            <p>{{ work.unitType === 'episode' ? '剧集' : '小说' }} · {{ work.totalUnits }} {{ unitName(work.unitType) }}</p>
            <h3>{{ work.title }}</h3>
            <NuxtLink :to="`/works/${encodeURIComponent(work.slug)}`">查看公开档案 ↗</NuxtLink>
          </div>

          <div class="version-track" aria-label="线性版本轨道">
            <span class="track-line" />
            <div :class="{ empty: !work.currentPublished }">
              <i />
              <small>当前发布</small>
              <NuxtLink
                v-if="work.currentPublished"
                data-open-current
                :to="`/admin/works/${work.id}/revisions/${work.currentPublished.id}`"
              >
                当前发布 v{{ work.currentPublished.version }}
              </NuxtLink>
              <strong v-else>尚未发布</strong>
            </div>
            <div :class="{ empty: !work.activeRevision }">
              <i />
              <small>编辑中</small>
              <strong v-if="work.activeRevision">
                {{ work.activeRevision.status === 'review' ? '审核中' : '编辑中草稿' }} v{{ work.activeRevision.version }}
              </strong>
              <span v-else>没有活动草稿</span>
            </div>
            <div :class="{ empty: work.history.length === 0 }">
              <i />
              <small>历史版本</small>
              <strong>{{ work.history.length }} 个历史版本</strong>
            </div>
          </div>

          <NuxtLink
            v-if="work.activeRevision"
            data-open-active
            class="open-work"
            :to="`/admin/works/${work.id}/revisions/${work.activeRevision.id}`"
          >
            继续编辑
            <UIcon name="i-lucide-arrow-right" aria-hidden="true" />
          </NuxtLink>
          <button
            v-else-if="work.currentPublished"
            data-create-revision
            class="open-work"
            type="button"
            :disabled="!hydrated || creatingRevisionFor === work.id"
            @click="createNextRevision(work.id)"
          >
            {{ creatingRevisionFor === work.id ? '正在创建…' : `基于 v${work.currentPublished.version} 创建草稿` }}
            <UIcon name="i-lucide-copy-plus" aria-hidden="true" />
          </button>
          <span v-else class="open-work open-work--disabled">先完成 V1 发布</span>
        </li>
      </ol>
    </section>
  </main>
</template>

<style scoped>
.admin-catalogue { color: #172033; }
.admin-heading {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 2rem;
  padding: clamp(2.5rem, 7vw, 5.5rem) 0 2rem;
}
.admin-heading p,
.index-label,
.work-title p,
.version-track small {
  color: #64748b;
  font: 600 .68rem/1.3 ui-monospace, SFMono-Regular, Menlo, monospace;
  letter-spacing: .07em;
  text-transform: uppercase;
}
.admin-heading p,
.admin-heading h1 { margin: 0; }
.admin-heading h1 {
  margin-top: .55rem;
  font: 600 clamp(2.5rem, 6vw, 5rem)/1 Songti SC, STSong, serif;
}
.admin-heading span { display: block; max-width: 42rem; margin-top: .8rem; color: #475569; }
.create-link,
.open-work,
.state-sheet button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .45rem;
  min-height: 42px;
  padding: 0 .9rem;
  border: 1px solid #2563eb;
  color: #fff;
  background: #2563eb;
  text-decoration: none;
  font-size: .82rem;
  font-weight: 700;
}
.work-index { border-top: 1px solid #172033; }
.index-label { display: flex; justify-content: space-between; padding: .7rem 0; border-bottom: 1px solid #cbd5e1; }
.index-label h2 { margin: 0; font: inherit; }
.state-sheet { display: grid; gap: .5rem; min-height: 16rem; align-content: center; border-bottom: 1px solid #cbd5e1; }
.state-sheet strong { font: 600 1.4rem/1.2 Songti SC, STSong, serif; }
.state-sheet a { color: #1d4ed8; }
.state-sheet button { width: fit-content; margin-top: .5rem; }
.work-list { margin: 0; padding: 0; list-style: none; }
.work-list > li {
  display: grid;
  grid-template-columns: minmax(12rem, .8fr) minmax(24rem, 1.5fr) auto;
  gap: 2rem;
  align-items: center;
  padding: 1.6rem .2rem;
  border-bottom: 1px solid #cbd5e1;
}
.work-title p,
.work-title h3 { margin: 0; }
.work-title h3 { margin: .35rem 0 .55rem; font: 600 1.55rem/1.2 Songti SC, STSong, serif; }
.work-title a { color: #475569; font-size: .78rem; }
.version-track { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; }
.track-line { position: absolute; top: 6px; right: 8%; left: 8%; height: 1px; background: #2563eb; }
.version-track div { position: relative; display: grid; gap: .25rem; padding-top: 1.25rem; }
.version-track i { position: absolute; z-index: 1; top: 0; left: 0; width: 11px; height: 11px; border: 2px solid #f7f9fc; border-radius: 50%; background: #2563eb; box-shadow: 0 0 0 1px #2563eb; }
.version-track .empty i { background: #f7f9fc; box-shadow: 0 0 0 1px #94a3b8; }
.version-track strong,
.version-track span { font-size: .8rem; }
.version-track a { color: #172033; font-size: .8rem; font-weight: 700; }
.open-work { min-width: 7rem; }
.open-work--disabled { border-color: #cbd5e1; color: #64748b; background: #f1f5f9; }
.catalogue-error { margin: 0; padding: .8rem 0; color: #be123c; border-bottom: 1px solid #fecdd3; }
.open-work:disabled { cursor: wait; opacity: .65; }
@media (max-width: 58rem) {
  .work-list > li { grid-template-columns: 1fr; gap: 1.2rem; }
  .open-work { width: fit-content; }
}
@media (max-width: 38rem) {
  .admin-heading { align-items: stretch; flex-direction: column; }
  .create-link { width: fit-content; }
  .version-track { grid-template-columns: 1fr; }
  .track-line { top: 0; right: auto; bottom: 0; left: 5px; width: 1px; height: auto; }
  .version-track div { padding: 0 0 0 1.5rem; }
}
</style>
