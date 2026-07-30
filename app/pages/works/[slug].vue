<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import GraphControlDeck from '../../components/relationship/GraphControlDeck.vue'
import GraphDetailsDrawer from '../../components/relationship/GraphDetailsDrawer.vue'
import GraphListFallback from '../../components/relationship/GraphListFallback.vue'
import type { RelationshipGraphHandle } from '../../components/relationship/RelationshipGraph.client.vue'
import { workGraphSchema } from '../../features/graph/graph.schema'
import { projectGraph } from '../../features/graph/projection'
import type { GraphSelection } from '../../features/graph/selection'

definePageMeta({ layout: 'graph' })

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
const selection = ref<GraphSelection>()
const selectedKey = computed(() => selection.value?.key)
const detailsOpen = ref(false)
const displayMode = ref<'graph' | 'list'>('graph')
const workPage = ref<HTMLElement>()
const relationshipGraph = ref<RelationshipGraphHandle>()
let selectionTrigger: HTMLElement | undefined

const returnToCatalogue = () => navigateTo('/')

watch(slug, () => {
  graphRefreshToken.value = 0
  selection.value = undefined
  detailsOpen.value = false
  selectionTrigger = undefined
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
    : workPage.value?.querySelector<HTMLElement>('[data-workspace-canvas]')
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
    detailsOpen.value = false
    void restoreSelectionFocus()
  }
}, { flush: 'sync' })

const openCharacterDetails = (key: string) => {
  captureSelectionTrigger()
  selection.value = { kind: 'character', key }
  detailsOpen.value = true
}

const handleCharacterSearch = async (key: string) => {
  toggleGraphFocus({ kind: 'character', key })
  await nextTick()
  if (selection.value?.kind === 'character' && selection.value.key === key) {
    relationshipGraph.value?.centerOn(key)
  }
}

const openRelationshipDetails = (key: string) => {
  captureSelectionTrigger()
  selection.value = { kind: 'relationship', key }
  detailsOpen.value = true
}

const openGraphDetails = (selected: GraphSelection) => {
  if (selected.kind === 'character') openCharacterDetails(selected.key)
  else openRelationshipDetails(selected.key)
}

const toggleGraphFocus = (nextSelection: GraphSelection) => {
  const isCurrent = selection.value?.kind === nextSelection.kind
    && selection.value.key === nextSelection.key
  selection.value = isCurrent ? undefined : nextSelection
  detailsOpen.value = false
}

const closeDetails = () => {
  detailsOpen.value = false
  void restoreSelectionFocus()
}

const handleDetailsOpenChange = (open: boolean) => {
  if (open) {
    detailsOpen.value = Boolean(selection.value)
  } else if (detailsOpen.value) {
    closeDetails()
  }
}

const handleRevisionStale = (expectedRevisionId: string) => {
  if (graph.value?.revision.id !== expectedRevisionId) return

  selection.value = undefined
  detailsOpen.value = false
  void restoreSelectionFocus()
  graphRefreshToken.value += 1
}

const clearFocus = async () => {
  view.clearFocus()
  await nextTick()
  relationshipGraph.value?.relayout()
}

const fitGraph = () => relationshipGraph.value?.fit()
const relayoutGraph = () => relationshipGraph.value?.relayout()

const isEditableShortcutTarget = (target: EventTarget | null) => {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable
    || target instanceof HTMLInputElement
    || target instanceof HTMLTextAreaElement
    || target instanceof HTMLSelectElement
}

const handleWorkspaceShortcut = (event: KeyboardEvent) => {
  if (
    event.key.toLowerCase() !== 'f'
    || event.defaultPrevented
    || event.repeat
    || event.metaKey
    || event.ctrlKey
    || event.altKey
    || displayMode.value !== 'graph'
    || isEditableShortcutTarget(event.target)
  ) return

  event.preventDefault()
  fitGraph()
}

onMounted(() => window.addEventListener('keydown', handleWorkspaceShortcut))
onBeforeUnmount(() => window.removeEventListener('keydown', handleWorkspaceShortcut))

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
  <main
      ref="workPage"
      data-workspace
      class="h-full min-h-0"
      :class="displayMode === 'list' ? 'grid grid-rows-[auto_minmax(0,1fr)]' : ''"
  >
    <div
        data-workspace-rail
        class="pointer-events-none z-20 flex items-center gap-2"
        :class="displayMode === 'list'
          ? 'relative px-2 pb-2 pt-2 sm:px-4 sm:pt-4'
          : 'absolute inset-x-2 top-1 sm:inset-x-4'"
    >
      <div data-workspace-back-slot class="pointer-events-auto flex shrink-0 items-center">
        <UButton
            data-workspace-back
            to="/"
            color="neutral"
            variant="link"
            size="xs"
            icon="i-lucide-arrow-left"
            aria-label="返回公开作品目录"
            @click.prevent="returnToCatalogue"
        />
      </div>
      <GraphControlDeck
          v-if="graph && projectedGraph && safeUnfocusedGraph"
          :revision-version="graph.revision.version"
          :unit-type="graph.work.unitType"
          :total-units="graph.work.totalUnits"
          :mode="view.state.mode"
          :unit="view.state.unit"
          :confirmation-pending="view.fullModeConfirmationPending.value"
          :characters="safeUnfocusedGraph.characters"
          :factions="safeUnfocusedGraph.factions"
          :faction-keys="view.state.factionKeys"
          :relationship-types="view.state.relationshipTypes"
          :layout-mode="view.state.layoutMode"
          :focus-character-key="view.state.focusCharacterKey"
          :character-count="projectedGraph.characters.length"
          :relationship-count="projectedGraph.relationships.length"
          :display-mode="displayMode"
          @update:unit="view.setUnit"
          @request-full="view.requestFullMode"
          @confirm-full="view.confirmFullMode"
          @cancel-full="view.cancelFullMode"
          @return-progress="view.returnToProgress"
          @update:faction-keys="updateFactionKeys"
          @update:relationship-types="view.setRelationshipTypes"
          @update:layout-mode="view.setLayoutMode"
          @update:display-mode="displayMode = $event"
          @select-character="handleCharacterSearch"
          @clear-focus="clearFocus"
          @fit="fitGraph"
          @relayout="relayoutGraph"
      />
    </div>

    <div v-if="status === 'pending'" class="absolute inset-0 grid place-content-center gap-2 p-6 text-center" aria-live="polite">
      <UIcon name="i-lucide-loader-circle" class="mx-auto size-6 animate-spin text-celadon-600 motion-reduce:animate-none" />
      <strong class="text-title">正在整理人物关系…</strong>
      <span class="text-body text-mist-600">读取公开版本并核对剧透边界。</span>
    </div>

    <div v-else-if="notFound" class="absolute inset-0 grid place-content-center justify-items-center gap-2 p-6 text-center" role="alert">
      <strong class="text-title">没有找到这部公开作品</strong>
      <span class="text-body text-mist-600">它可能尚未发布，或链接已经变更。</span>
      <UButton to="/" color="neutral" variant="outline">返回作品目录</UButton>
    </div>

    <div v-else-if="error || invalidPayload" class="absolute inset-0 grid place-content-center justify-items-center gap-2 p-6 text-center" role="alert">
      <strong class="text-title">{{ invalidPayload ? '关系数据无法识别' : '关系图暂时无法读取' }}</strong>
      <span class="text-body text-mist-600">{{ invalidPayload ? '公开版本的数据格式不正确。' : '请检查网络后重试。' }}</span>
      <UButton color="neutral" variant="outline" @click="refresh()">重新读取关系图</UButton>
    </div>

    <template v-else-if="graph && projectedGraph && safeUnfocusedGraph">
      <div
          data-workspace-canvas
          tabindex="-1"
          class="overflow-hidden bg-mist-100 outline-none"
          :class="displayMode === 'list' ? 'relative min-h-0' : 'absolute inset-0'"
      >
        <RelationshipGraph
            v-if="displayMode === 'graph'"
            ref="relationshipGraph"
            class="h-full w-full"
            :graph="projectedGraph"
            :layout-mode="view.state.layoutMode"
            :selected-key="selectedKey"
            @focus-character="key => toggleGraphFocus({ kind: 'character', key })"
            @focus-relationship="key => toggleGraphFocus({ kind: 'relationship', key })"
            @select-character="openCharacterDetails"
            @select-relationship="openRelationshipDetails"
        />
        <GraphListFallback
            v-else
            :graph="projectedGraph"
            :unit-type="graph.work.unitType"
            :selection="selection"
            @select="openGraphDetails"
        />
        <div
            v-if="displayMode === 'graph' && projectedGraph.characters.length === 0"
            class="absolute left-1/2 top-1/2 grid w-[min(90%,24rem)] -translate-x-1/2 -translate-y-1/2 justify-items-center gap-2 border border-mist-300 bg-mist-50/95 p-5 text-center shadow-xl"
        >
          <strong class="text-title">当前筛选没有可显示的人物</strong>
          <span class="text-ui text-mist-600">清除人物聚焦或筛选条件后再看。</span>
          <UButton v-if="view.state.focusCharacterKey" size="sm" variant="soft" @click="clearFocus">清除人物聚焦</UButton>
        </div>
      </div>

      <USlideover
          :open="detailsOpen"
          side="right"
          :ui="{ content: 'w-full sm:max-w-96' }"
          @update:open="handleDetailsOpenChange"
      >
        <template #content>
          <GraphDetailsDrawer
              class="h-full"
              :slug="slug"
              :unit-type="graph.work.unitType"
              :expected-revision-id="graph.revision.id"
              :selection="selection"
              @close="closeDetails"
              @focus-character="view.setFocusCharacter"
              @revision-stale="handleRevisionStale"
          />
        </template>
      </USlideover>
    </template>
  </main>
</template>
