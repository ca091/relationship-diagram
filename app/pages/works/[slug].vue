<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import GraphDetailsDrawer from '../../components/relationship/GraphDetailsDrawer.vue'
import GraphListFallback from '../../components/relationship/GraphListFallback.vue'
import GraphToolbar from '../../components/relationship/GraphToolbar.vue'
import SpoilerControl from '../../components/relationship/SpoilerControl.vue'
import { workGraphSchema } from '../../features/graph/graph.schema'
import { projectGraph } from '../../features/graph/projection'
import type { GraphSelection } from '../../features/graph/selection'

const route = useRoute()
const slug = computed(() => {
  const value = Array.isArray(route.params.slug) ? route.params.slug[0] : route.params.slug
  return typeof value === 'string' ? value : ''
})

const graphRefreshToken = ref(0)
const graphRequest = computed(() => {
  const endpoint = `/api/works/${encodeURIComponent(slug.value)}/graph`
  return graphRefreshToken.value > 0 ? `${endpoint}?refresh=${graphRefreshToken.value}` : endpoint
})
const graphFetchKey = computed(() => `public-work-graph:${slug.value}:${graphRefreshToken.value}`)
const { data, error, status, refresh } = await useFetch<unknown>(graphRequest, {
  key: graphFetchKey
})

const parsedGraph = computed(() => workGraphSchema.safeParse(data.value))
const graph = computed(() => (
  parsedGraph.value.success && parsedGraph.value.data.work.slug === slug.value
    ? parsedGraph.value.data
    : undefined
))
const invalidPayload = computed(() => status.value === 'success' && data.value !== undefined && !graph.value)
const notFound = computed(() => {
  const value = error.value as { statusCode?: number, status?: number } | null
  return value?.statusCode === 404 || value?.status === 404
})
const totalUnits = computed(() => graph.value?.work.totalUnits)
const view = useGraphViewState(slug, totalUnits)
const characterSearch = ref('')
const selection = ref<GraphSelection>()
const selectedKey = computed(() => selection.value?.key)
const displayMode = ref<'graph' | 'list'>('graph')
const workPage = ref<HTMLElement>()
let selectionTrigger: HTMLElement | undefined

watch(slug, () => {
  graphRefreshToken.value = 0
  selection.value = undefined
  selectionTrigger = undefined
  characterSearch.value = ''
  displayMode.value = 'graph'
}, { flush: 'sync' })

const projectionState = computed(() => ({
  mode: view.state.mode,
  unit: view.state.unit,
  factionKeys: [...view.state.factionKeys],
  relationshipTypes: [...view.state.relationshipTypes],
  ...(view.state.focusCharacterKey
    ? { focusCharacterKey: view.state.focusCharacterKey }
    : {})
}))

const safeUnfocusedGraph = computed(() => {
  if (!graph.value) return undefined
  const { focusCharacterKey: _focus, ...withoutFocus } = projectionState.value
  return projectGraph(graph.value, withoutFocus)
})

const projectedGraph = computed(() => (
  graph.value ? projectGraph(graph.value, projectionState.value) : undefined
))

const restoreSelectionFocus = async () => {
  await nextTick()
  const trigger = selectionTrigger
  selectionTrigger = undefined
  const triggerStyle = trigger?.isConnected ? getComputedStyle(trigger) : undefined
  const target = trigger?.isConnected
    && triggerStyle?.display !== 'none'
    && triggerStyle?.visibility !== 'hidden'
    ? trigger
    : workPage.value?.querySelector<HTMLElement>(
        displayMode.value === 'list' ? '[data-view-list]' : '[data-view-graph]'
      )
  target?.focus()
}

const captureSelectionTrigger = () => {
  const activeElement = document.activeElement
  if (activeElement instanceof HTMLElement && activeElement !== document.body) {
    selectionTrigger = activeElement
  }
}

watch([projectedGraph, selection], ([projected, selected]) => {
  if (!projected || !selected) return
  const remainsVisible = selected.kind === 'character'
    ? projected.characters.some(character => character.key === selected.key)
    : projected.relationships.some(relationship => relationship.key === selected.key)
  if (!remainsVisible) {
    selection.value = undefined
    void restoreSelectionFocus()
  }
}, { flush: 'sync' })

const handleCharacterSelection = (key: string) => {
  captureSelectionTrigger()
  selection.value = { kind: 'character', key }
  view.setFocusCharacter(key)
  const character = safeUnfocusedGraph.value?.characters.find(item => item.key === key)
  if (character) characterSearch.value = character.name
}

const handleRelationshipSelection = (key: string) => {
  captureSelectionTrigger()
  selection.value = { kind: 'relationship', key }
}

const handleGraphSelection = (selected: GraphSelection) => {
  if (selected.kind === 'character') handleCharacterSelection(selected.key)
  else handleRelationshipSelection(selected.key)
}

const closeDetails = () => {
  selection.value = undefined
  void restoreSelectionFocus()
}

const handleRevisionStale = (expectedRevisionId: string) => {
  if (graph.value?.revision.id !== expectedRevisionId) return

  selection.value = undefined
  void restoreSelectionFocus()
  graphRefreshToken.value += 1
}

const clearFocus = () => {
  view.clearFocus()
  selection.value = undefined
  characterSearch.value = ''
}

const updateFactionKeys = (keys: string[]) => {
  const allowed = new Set(safeUnfocusedGraph.value?.factions.map(faction => faction.key) ?? [])
  view.setFactionKeys(keys.filter(key => allowed.has(key)))
}

useSeoMeta({
  title: () => graph.value ? `${graph.value.work.title} · 人物关系档案` : '人物关系档案',
  description: () => graph.value
    ? `按阅读进度查看《${graph.value.work.title}》的人物关系。`
    : '按阅读进度查看人物关系。'
})
</script>

<template>
  <main ref="workPage" class="work-page">
    <nav class="work-page__crumb" aria-label="面包屑">
      <NuxtLink to="/">公开作品</NuxtLink>
      <span aria-hidden="true">/</span>
      <span>{{ graph?.work.title ?? '关系档案' }}</span>
    </nav>

    <header class="work-docket">
      <div>
        <p>关系档案 · Relationship map</p>
        <h1>{{ graph?.work.title ?? '作品关系档案' }}</h1>
      </div>
      <dl v-if="graph">
        <div>
          <dt>图谱版本</dt>
          <dd>v{{ graph.revision.version }}</dd>
        </div>
        <div>
          <dt>作品长度</dt>
          <dd>{{ graph.work.totalUnits }} {{ graph.work.unitType === 'episode' ? '集' : '章' }}</dd>
        </div>
        <div>
          <dt>当前视图</dt>
          <dd>{{ view.state.mode === 'full' ? '完整关系' : `进度 ${view.state.unit}` }}</dd>
        </div>
      </dl>
    </header>

    <section class="work-stage" aria-labelledby="graph-stage-title">
      <h2 id="graph-stage-title" class="work-stage__title">人物关系图</h2>

      <div v-if="status === 'pending'" class="work-stage__message" aria-live="polite">
        <UIcon name="i-lucide-loader-circle" class="work-stage__spinner" />
        <strong>正在整理人物关系…</strong>
        <span>读取公开版本并核对剧透边界。</span>
      </div>

      <div v-else-if="notFound" class="work-stage__message" role="alert">
        <strong>没有找到这部公开作品</strong>
        <span>它可能尚未发布，或链接已经变更。</span>
        <UButton to="/" color="neutral" variant="outline">返回作品目录</UButton>
      </div>

      <div v-else-if="error || invalidPayload" class="work-stage__message" role="alert">
        <strong>{{ invalidPayload ? '关系数据无法识别' : '关系图暂时无法读取' }}</strong>
        <span>{{ invalidPayload ? '公开版本的数据格式不正确。' : '请检查网络后重试。' }}</span>
        <UButton color="neutral" variant="outline" @click="refresh()">重新读取关系图</UButton>
      </div>

      <template v-else-if="graph && projectedGraph && safeUnfocusedGraph">
        <SpoilerControl
          :mode="view.state.mode"
          :unit="view.state.unit"
          :total-units="graph.work.totalUnits"
          :unit-type="graph.work.unitType"
          :confirmation-pending="view.fullModeConfirmationPending.value"
          @update:unit="view.setUnit"
          @request-full="view.requestFullMode"
          @confirm-full="view.confirmFullMode"
          @cancel-full="view.cancelFullMode"
          @return-progress="view.returnToProgress"
        />

        <GraphToolbar
          v-model:search="characterSearch"
          :characters="safeUnfocusedGraph.characters"
          :factions="safeUnfocusedGraph.factions"
          :faction-keys="view.state.factionKeys"
          :relationship-types="view.state.relationshipTypes"
          :layout-mode="view.state.layoutMode"
          :focus-character-key="view.state.focusCharacterKey"
          :character-count="projectedGraph.characters.length"
          :relationship-count="projectedGraph.relationships.length"
          @update:faction-keys="updateFactionKeys"
          @update:relationship-types="view.setRelationshipTypes"
          @update:layout-mode="view.setLayoutMode"
          @select-character="handleCharacterSelection"
          @clear-focus="clearFocus"
        />

        <div class="work-stage__view-switch" role="group" aria-label="关系数据展现方式">
          <span>展现方式</span>
          <UButton
            data-view-graph
            color="neutral"
            size="xs"
            :variant="displayMode === 'graph' ? 'solid' : 'ghost'"
            :aria-pressed="displayMode === 'graph'"
            @click="displayMode = 'graph'"
          >
            互动关系图
          </UButton>
          <UButton
            data-view-list
            color="neutral"
            size="xs"
            :variant="displayMode === 'list' ? 'solid' : 'ghost'"
            :aria-pressed="displayMode === 'list'"
            @click="displayMode = 'list'"
          >
            语义列表
          </UButton>
        </div>

        <div class="work-stage__explorer" :class="{ 'work-stage__explorer--details': selection }">
          <div class="work-stage__canvas">
            <RelationshipGraph
              v-if="displayMode === 'graph'"
              :graph="projectedGraph"
              :layout-mode="view.state.layoutMode"
              :selected-key="selectedKey"
              @select-character="handleCharacterSelection"
              @select-relationship="handleRelationshipSelection"
            />
            <GraphListFallback
              v-else
              :graph="projectedGraph"
              :unit-type="graph.work.unitType"
              :selection="selection"
              @select="handleGraphSelection"
            />
            <div
              v-if="displayMode === 'graph' && projectedGraph.characters.length === 0"
              class="work-stage__empty"
            >
              <strong>当前筛选没有可显示的人物</strong>
              <span>清除人物聚焦或筛选条件后再看。</span>
              <UButton v-if="view.state.focusCharacterKey" size="sm" variant="soft" @click="clearFocus">
                清除人物聚焦
              </UButton>
            </div>
          </div>
          <GraphDetailsDrawer
            v-if="selection"
            :slug="slug"
            :unit-type="graph.work.unitType"
            :expected-revision-id="graph.revision.id"
            :selection="selection"
            @close="closeDetails"
            @revision-stale="handleRevisionStale"
          />
        </div>
      </template>
    </section>
  </main>
</template>

<style scoped>
.work-page {
  color: #172033;
}

.work-page__crumb {
  display: flex;
  gap: 0.5rem;
  padding: 0.8rem 0;
  border-bottom: 1px solid #cbd5e1;
  color: #64748b;
  font-size: 0.75rem;
}

.work-page__crumb a {
  color: #2563eb;
  text-underline-offset: 0.2em;
}

.work-page__crumb a:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 3px;
}

.work-docket {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2rem;
  align-items: end;
  padding: 2.25rem 0 1.5rem;
}

.work-docket p,
.work-docket dt,
.work-stage__title {
  color: #64748b;
  font: 600 0.66rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.work-docket h1 {
  margin-top: 0.4rem;
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: clamp(2rem, 4.5vw, 4rem);
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: -0.035em;
}

.work-docket dl {
  display: grid;
  grid-template-columns: repeat(3, auto);
  margin: 0;
  border-top: 1px solid #172033;
  border-bottom: 1px solid #cbd5e1;
}

.work-docket dl div {
  min-width: 7rem;
  padding: 0.65rem 0.85rem;
  border-right: 1px solid #cbd5e1;
}

.work-docket dl div:last-child {
  border-right: 0;
}

.work-docket dd {
  margin: 0.3rem 0 0;
  font: 600 0.8rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.work-stage {
  border-top: 1px solid #172033;
}

.work-stage__title {
  padding: 0.65rem 0;
}

.work-stage__view-switch {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.35rem;
  min-height: 2.65rem;
  padding: 0.4rem 0.7rem;
  border: 1px solid #cbd5e1;
  border-top: 0;
  background: #fff;
}

.work-stage__view-switch > span {
  margin-right: auto;
  color: #64748b;
  font: 600 0.65rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.work-stage__explorer {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  border: 1px solid #cbd5e1;
  border-top: 0;
}

.work-stage__explorer--details {
  grid-template-columns: minmax(0, 1fr) minmax(17rem, 22rem);
}

.work-stage__canvas {
  position: relative;
  min-height: 25rem;
  height: clamp(28rem, 66vh, 48rem);
  background-color: #f7f9fc;
  background-image:
    linear-gradient(rgb(203 213 225 / 30%) 1px, transparent 1px),
    linear-gradient(90deg, rgb(203 213 225 / 30%) 1px, transparent 1px);
  background-size: 22px 22px;
}

.work-stage__canvas :deep(.relationship-graph) {
  width: 100%;
  height: 100%;
  min-height: 25rem;
  border: 0;
  border-radius: 0;
}

.work-stage__canvas :deep(.relationship-graph:focus-visible) {
  outline: 3px solid #2563eb;
  outline-offset: -3px;
}

.work-stage__message {
  display: flex;
  min-height: 25rem;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 0.55rem;
  border: 1px solid #cbd5e1;
  background: #f7f9fc;
  color: #334155;
  padding: 2rem;
}

.work-stage__message strong,
.work-stage__empty strong {
  color: #172033;
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: 1.35rem;
}

.work-stage__spinner {
  animation: spin 1s linear infinite;
}

.work-stage__empty {
  position: absolute;
  inset: 50% auto auto 50%;
  display: flex;
  width: min(90%, 24rem);
  transform: translate(-50%, -50%);
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 1.4rem;
  border: 1px solid #cbd5e1;
  background: rgb(255 255 255 / 94%);
  color: #334155;
  text-align: center;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 52rem) {
  .work-docket {
    grid-template-columns: 1fr;
  }

  .work-docket dl {
    width: 100%;
  }

  .work-docket dl div {
    min-width: 0;
  }

  .work-stage__explorer--details {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 30rem) {
  .work-docket dl {
    grid-template-columns: 1fr;
  }

  .work-docket dl div {
    border-right: 0;
    border-bottom: 1px solid #cbd5e1;
  }

  .work-docket dl div:last-child {
    border-bottom: 0;
  }

  .work-stage__canvas {
    min-height: 23rem;
    height: 32rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .work-stage__spinner { animation: none; }
}
</style>
