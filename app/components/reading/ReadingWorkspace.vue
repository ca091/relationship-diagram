<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { RelationshipGraphHandle } from '../relationship/RelationshipGraph.client.vue'
import type { CytoscapeLayoutMode } from '../../features/graph/cytoscape-elements'
import { projectGraph } from '../../features/graph/projection'
import type { GraphSelection } from '../../features/graph/selection'
import type { ReadingChapterResponse, ReadingDirectory } from '../../features/reading/reading.schema'

const props = defineProps<{
  directory: ReadingDirectory
  response?: ReadingChapterResponse | null
  selectedId: string
  loading?: boolean
  errorMessage?: string | null
}>()
const emit = defineEmits<{ 'select-chapter': [id: string], retry: [] }>()

const textOpen = ref(true)
const interactive = ref(false)
onMounted(() => { interactive.value = true })
const contentsOpen = ref(false)
const detailsOpen = ref(false)
const layoutMode = ref<CytoscapeLayoutMode>('faction')
const selection = ref<GraphSelection>()
const relationshipGraph = ref<RelationshipGraphHandle>()
const searchKey = ref<string>()
const chapter = computed(() => props.response?.chapter ?? props.directory.manifest.chapters.find(item => item.id === props.selectedId))
const link = computed(() => props.response?.link ?? props.directory.link)
const projected = computed(() => props.response?.graph
  ? projectGraph(props.response.graph, { mode: 'progress', unit: props.response.chapter.graphUnit - 1 })
  : undefined)
const paragraphs = computed(() => props.response?.chapter.text?.split(/\r?\n\s*\r?\n/) ?? [])
const index = computed(() => props.directory.manifest.chapters.findIndex(item => item.id === props.selectedId))
const searchItems = computed(() => projected.value?.characters.map(character => ({ label: character.name, key: character.key })) ?? [])
const selectedCharacter = computed(() => selection.value?.kind === 'character'
  ? projected.value?.characters.find(character => character.key === selection.value?.key) : undefined)
const visibleRelationships = computed(() => projected.value?.relationships.filter(relationship => selection.value?.kind === 'character'
  ? relationship.sourceKey === selection.value.key || relationship.targetKey === selection.value.key
  : relationship.key === selection.value?.key) ?? [])
const characterName = (key: string) => projected.value?.characters.find(character => character.key === key)?.name ?? ''

function choose(id: string) {
  contentsOpen.value = false
  emit('select-chapter', id)
}
function select(kind: GraphSelection['kind'], key: string, details = false) {
  selection.value = { kind, key }
  detailsOpen.value = details
}
function findCharacter(key: string | undefined) {
  if (!key) return
  select('character', key, true)
  relationshipGraph.value?.centerOn(key)
}

watch(() => props.selectedId, () => {
  selection.value = undefined
  searchKey.value = undefined
  detailsOpen.value = false
})
watch(textOpen, (open) => {
  if (open) detailsOpen.value = false
})
</script>

<template>
  <main class="flex h-full min-h-0 overflow-hidden" data-reading-workspace :data-reading-ready="interactive">
    <aside class="hidden w-64 shrink-0 flex-col border-r border-mist-300 bg-mist-50 md:flex">
      <header class="border-b border-mist-200 px-5 py-5">
        <UButton to="/list" icon="i-lucide-arrow-left" label="阅读书目" color="neutral" variant="link" class="-ml-2 mb-4" />
        <h1 class="font-serif text-xl font-semibold">{{ directory.manifest.work.title }}</h1>
        <p class="mt-2 text-xs text-mist-600">{{ directory.manifest.edition.title }}</p>
      </header>
      <div class="flex justify-between px-5 pt-4 text-xs text-mist-600"><span>章节目录</span><span>{{ directory.manifest.chapters.length }} 章</span></div>
      <ReadingChapterList :chapters="directory.manifest.chapters" :selected-id="selectedId" :disabled="!interactive" class="min-h-0 flex-1" @select="choose" />
    </aside>

    <section class="flex min-w-0 flex-1 flex-col" aria-label="阅读与关系图">
      <header class="flex min-h-16 shrink-0 items-center gap-2 border-b border-mist-300 bg-mist-50 px-3 sm:px-6">
        <UButton :disabled="!interactive" icon="i-lucide-list" aria-label="打开章节目录" color="neutral" variant="ghost" class="md:hidden" @click="contentsOpen = true" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-medium">{{ chapter?.title ?? '选择章节' }}</p>
          <p class="mt-1 truncate text-xs text-mist-600">{{ directory.manifest.work.title }}</p>
        </div>
        <UButton
          data-toggle-reading :disabled="!interactive" :icon="textOpen ? 'i-lucide-network' : 'i-lucide-book-open'"
          :label="textOpen ? '收起正文' : '展开正文'" :aria-expanded="textOpen" aria-controls="reading-body"
          color="neutral" variant="outline" @click="textOpen = !textOpen"
        />
      </header>

      <div class="relative min-h-0 flex-1 bg-mist-100">
        <div class="absolute inset-0" :inert="textOpen" :aria-hidden="textOpen" data-reading-graph-layer>
          <RelationshipGraph
            v-if="projected" ref="relationshipGraph" class="h-full" :graph="projected" :layout-mode="layoutMode" :selected-key="selection?.key"
            @focus-character="select('character', $event)" @focus-relationship="select('relationship', $event)"
            @select-character="select('character', $event, true)" @select-relationship="select('relationship', $event, true)"
          />
          <p v-if="!projected || projected.characters.length === 0" class="pointer-events-none absolute inset-0 flex items-center justify-center px-8 text-center text-sm text-mist-600">
            {{ link.reason ?? (loading ? '正在读取关系图…' : '本章开始前暂无已公开人物。') }}
          </p>
          <div v-if="projected" class="absolute inset-x-0 top-0 flex flex-wrap items-center gap-2 border-b border-mist-200 bg-mist-50 p-3">
            <USelectMenu v-model="searchKey" :items="searchItems" value-key="key" placeholder="查找已公开人物" aria-label="查找已公开人物" class="w-48" @update:model-value="findCharacter" />
            <USelect v-model="layoutMode" :items="[{ label: '按阵营', value: 'faction' }, { label: '自由布局', value: 'free' }]" aria-label="关系图布局" class="w-28" />
            <UButton icon="i-lucide-scan" aria-label="适应画布" color="neutral" variant="ghost" @click="relationshipGraph?.fit()" />
            <UButton icon="i-lucide-zoom-in" aria-label="放大关系图" color="neutral" variant="ghost" @click="relationshipGraph?.zoomBy(1.25)" />
            <UButton icon="i-lucide-zoom-out" aria-label="缩小关系图" color="neutral" variant="ghost" @click="relationshipGraph?.zoomBy(0.8)" />
            <UButton :to="`/works/${directory.manifest.work.slug}`" label="独立关系图" color="neutral" variant="link" class="ml-auto" />
          </div>
        </div>

        <article v-show="textOpen" id="reading-body" class="absolute inset-0 overflow-y-auto overscroll-contain bg-mist-50" data-reading-body aria-label="章节正文">
          <div class="mx-auto max-w-3xl px-6 py-10 sm:px-12 sm:py-16">
            <p v-if="link.reason" class="mb-8 border-l-2 border-mist-400 pl-4 text-sm text-mist-600" role="status">{{ link.reason }}</p>
            <h2 class="mb-10 text-center font-serif text-2xl font-semibold sm:text-3xl">{{ chapter?.title ?? '选择章节' }}</h2>
            <p v-if="loading" class="py-12 text-center text-mist-600" role="status">正在读取本章原文…</p>
            <div v-else-if="errorMessage" class="space-y-4 text-center" role="alert">
              <p>{{ errorMessage }}</p>
              <UButton label="重新读取" color="neutral" variant="outline" @click="emit('retry')" />
            </div>
            <p v-else-if="response?.chapter.text === null" class="py-12 text-center text-mist-600">本章原文缺失，请选择其他章节。</p>
            <div v-else class="space-y-6 font-serif text-lg leading-[2.1] sm:text-xl">
              <p v-for="(paragraph, paragraphIndex) in paragraphs" :key="paragraphIndex" class="whitespace-pre-wrap break-words indent-[2em]">{{ paragraph }}</p>
            </div>
            <nav class="mt-16 flex justify-between gap-4 border-t border-mist-200 pt-6" aria-label="相邻章节">
              <UButton :disabled="!interactive || index <= 0" icon="i-lucide-chevron-left" label="上一章" color="neutral" variant="ghost" @click="choose(directory.manifest.chapters[index - 1]!.id)" />
              <UButton :disabled="!interactive || index < 0 || index >= directory.manifest.chapters.length - 1" trailing-icon="i-lucide-chevron-right" label="下一章" color="neutral" variant="ghost" @click="choose(directory.manifest.chapters[index + 1]!.id)" />
            </nav>
          </div>
        </article>
      </div>
    </section>

    <USlideover v-model:open="contentsOpen" side="left" title="章节目录" :description="directory.manifest.work.title">
      <template #body>
        <UButton to="/list" icon="i-lucide-arrow-left" label="阅读书目" color="neutral" variant="link" class="mb-4" />
        <ReadingChapterList :chapters="directory.manifest.chapters" :selected-id="selectedId" :disabled="!interactive" @select="choose" />
      </template>
    </USlideover>
    <USlideover v-model:open="detailsOpen" :title="selectedCharacter?.name ?? '当前可见关系'" description="仅展示本章开始前已公开的名称和关系。">
      <template #body>
        <ul class="space-y-5" data-reading-details>
          <li v-for="relationship in visibleRelationships" :key="relationship.key" class="border-b border-mist-200 pb-5">
            <p>{{ characterName(relationship.sourceKey) }} {{ relationship.directed ? '→' : '—' }} {{ characterName(relationship.targetKey) }}</p>
            <p class="mt-2 text-sm text-mist-600">{{ relationship.label }}</p>
          </li>
        </ul>
        <p v-if="visibleRelationships.length === 0" class="text-sm text-mist-600">暂无已公开关系。</p>
      </template>
    </USlideover>
  </main>
</template>
