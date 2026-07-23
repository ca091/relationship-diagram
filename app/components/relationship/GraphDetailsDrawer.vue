<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import {
  publicCharacterDetailSchema,
  publicRelationshipDetailSchema,
  type PublicCharacterDetail,
  type PublicRelationshipDetail
} from '../../features/graph/public-detail.schema'
import type { RelationshipType } from '../../features/graph/graph.schema'
import type { GraphSelection } from '../../features/graph/selection'

const props = defineProps<{
  slug: string
  unitType: 'episode' | 'chapter'
  expectedRevisionId: string
  selection?: GraphSelection
}>()

const emit = defineEmits<{
  close: []
  'focus-character': [key: string]
  'revision-stale': [expectedRevisionId: string]
}>()

type DetailStatus = 'idle' | 'loading' | 'ready' | 'not-found' | 'invalid' | 'stale' | 'error'

const status = ref<DetailStatus>('idle')
const characterDetail = ref<PublicCharacterDetail>()
const relationshipDetail = ref<PublicRelationshipDetail>()
const retryCount = ref(0)
const detailHeading = ref<HTMLElement>()
let requestSequence = 0

const relationTypeLabels: Record<RelationshipType, string> = {
  family: '亲属',
  romance: '情感',
  friend: '朋友',
  enemy: '对立',
  mentor: '师生',
  loyalty: '效忠',
  control: '控制',
  other: '其他'
}

const headingId = computed(() => {
  const key = props.selection?.key ?? 'empty'
  return `graph-detail-${props.selection?.kind ?? 'none'}-${key}`.replace(/[^a-zA-Z0-9_-]/g, '-')
})
const unitName = computed(() => props.unitType === 'episode' ? '集' : '章')
const detailHeadingText = computed(() => {
  if (props.selection?.kind === 'character') {
    return characterDetail.value
      ? `人物档案：${characterDetail.value.character.name}`
      : '人物档案'
  }
  return relationshipDetail.value
    ? `关系档案：${relationshipDetail.value.relationship.label}`
    : '关系档案'
})

const endpointFor = (selection: GraphSelection) => {
  const collection = selection.kind === 'character' ? 'characters' : 'relationships'
  return `/api/works/${encodeURIComponent(props.slug)}/${collection}/${encodeURIComponent(selection.key)}`
}

const responseStatus = (error: unknown) => {
  if (typeof error !== 'object' || error === null) return undefined
  if ('statusCode' in error && typeof error.statusCode === 'number') return error.statusCode
  if ('status' in error && typeof error.status === 'number') return error.status
  if ('response' in error && typeof error.response === 'object' && error.response !== null
    && 'status' in error.response && typeof error.response.status === 'number') return error.response.status
  return undefined
}

const markRevisionStale = () => {
  characterDetail.value = undefined
  relationshipDetail.value = undefined
  status.value = 'stale'
  emit('revision-stale', props.expectedRevisionId)
}

watch(
  () => [
    props.slug,
    props.expectedRevisionId,
    props.selection?.kind,
    props.selection?.key,
    retryCount.value
  ] as const,
  async ([, , kind, key], _previous, onCleanup) => {
    const sequence = ++requestSequence
    characterDetail.value = undefined
    relationshipDetail.value = undefined

    if (!kind || !key) {
      status.value = 'idle'
      return
    }

    const selection = { kind, key } as GraphSelection
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    status.value = 'loading'

    try {
      const payload = await $fetch<unknown>(endpointFor(selection), {
        signal: controller.signal,
        headers: { 'If-Match': `"revision-${props.expectedRevisionId}"` }
      })
      if (sequence !== requestSequence || controller.signal.aborted) return

      if (selection.kind === 'character') {
        const parsed = publicCharacterDetailSchema.safeParse(payload)
        if (!parsed.success || parsed.data.work.slug !== props.slug
          || parsed.data.character.key !== selection.key) {
          status.value = 'invalid'
          return
        }
        if (parsed.data.revision.id !== props.expectedRevisionId) {
          markRevisionStale()
          return
        }
        characterDetail.value = parsed.data
      } else {
        const parsed = publicRelationshipDetailSchema.safeParse(payload)
        if (!parsed.success || parsed.data.work.slug !== props.slug
          || parsed.data.relationship.key !== selection.key) {
          status.value = 'invalid'
          return
        }
        if (parsed.data.revision.id !== props.expectedRevisionId) {
          markRevisionStale()
          return
        }
        relationshipDetail.value = parsed.data
      }
      status.value = 'ready'
    } catch (error) {
      if (sequence !== requestSequence || controller.signal.aborted) return
      const responseCode = responseStatus(error)
      if (responseCode === 412) markRevisionStale()
      else status.value = responseCode === 404 ? 'not-found' : 'error'
    }
  },
  { immediate: true }
)

watch(
  () => [props.selection?.kind, props.selection?.key] as const,
  async ([kind, key]) => {
    if (!kind || !key) return
    await nextTick()
    detailHeading.value?.focus()
  },
  { immediate: true, flush: 'post' }
)

const retry = () => {
  retryCount.value += 1
}
</script>

<template>
  <aside
    v-if="selection"
    class="graph-details relative flex h-full min-w-0 flex-col overflow-y-auto overscroll-contain border-l border-mist-300 bg-mist-50 text-mist-900"
    data-graph-details
    role="region"
    :aria-labelledby="headingId"
    aria-live="polite"
    @keydown.esc.stop.prevent="emit('close')"
  >
    <header class="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-mist-300 bg-mist-50/95 px-4 py-3 backdrop-blur">
      <div>
        <p class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">公开版本 · Entity record</p>
        <h2
          :id="headingId"
          ref="detailHeading"
          data-detail-heading
          class="mt-1 font-serif text-title font-semibold text-mist-950 outline-none"
          tabindex="-1"
        >
          {{ detailHeadingText }}
        </h2>
      </div>
      <UButton
        data-close-details
        type="button"
        color="neutral"
        variant="ghost"
        size="sm"
        icon="i-lucide-x"
        aria-label="关闭详情"
        @click="emit('close')"
      >
        关闭
      </UButton>
    </header>

    <div v-if="status === 'loading'" class="my-auto grid gap-2 px-4 py-6 text-mist-600">
      <UIcon name="i-lucide-loader-circle" class="size-5 animate-spin motion-reduce:animate-none" />
      <strong class="font-serif text-lg text-mist-950">正在读取公开详情…</strong>
    </div>

    <div v-else-if="status === 'not-found'" class="my-auto grid gap-2 px-4 py-6 text-mist-600" role="alert">
      <strong class="font-serif text-lg text-mist-950">没有找到这条公开详情</strong>
      <p>它可能不在当前公开版本中。</p>
    </div>

    <div v-else-if="status === 'invalid'" class="my-auto grid gap-2 px-4 py-6 text-mist-600" role="alert">
      <strong class="font-serif text-lg text-mist-950">详情数据无法识别</strong>
      <p>服务返回的数据与公开详情格式不一致。</p>
    </div>

    <div v-else-if="status === 'stale'" class="my-auto grid gap-2 px-4 py-6 text-mist-600" role="alert">
      <strong class="font-serif text-lg text-mist-950">公开版本已更新</strong>
      <p>正在重新读取最新关系图，请稍后重新选择人物或关系。</p>
    </div>

    <div v-else-if="status === 'error'" class="my-auto grid gap-2 px-4 py-6 text-mist-600" role="alert">
      <strong class="font-serif text-lg text-mist-950">详情暂时无法读取</strong>
      <p>请检查网络后重新读取。</p>
      <UButton
        data-retry-details
        type="button"
        color="neutral"
        variant="outline"
        size="sm"
        @click="retry"
      >
        重新读取详情
      </UButton>
    </div>

    <article v-else-if="status === 'ready' && characterDetail" class="grid">
      <div class="grid gap-1 border-b border-mist-300 px-4 pb-4 pt-5">
        <span class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">人物</span>
        <h3 class="font-serif text-[clamp(1.55rem,3vw,2.15rem)] font-semibold leading-tight text-mist-950">{{ characterDetail.character.name }}</h3>
        <p v-if="characterDetail.character.aliases.length" class="text-ui text-mist-600">
          别名：{{ characterDetail.character.aliases.join('、') }}
        </p>
      </div>
      <p class="border-b border-mist-300 px-4 py-4 leading-7 text-mist-700">{{ characterDetail.character.summary }}</p>
      <div class="border-b border-mist-300 px-4 py-3">
        <UButton
          data-focus-character
          color="primary"
          variant="soft"
          icon="i-lucide-focus"
          @click="emit('focus-character', characterDetail.character.key)"
        >
          聚焦人物关系
        </UButton>
      </div>
      <dl class="m-0">
        <div class="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-mist-200 px-4 py-3">
          <dt class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">阵营</dt>
          <dd class="m-0 text-ui text-mist-700">{{ characterDetail.faction?.name ?? '未标注' }}</dd>
        </div>
        <div class="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-mist-200 px-4 py-3">
          <dt class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">初次出现</dt>
          <dd class="m-0 text-ui text-mist-700">第 {{ characterDetail.character.introducedAt }} {{ unitName }}</dd>
        </div>
        <div class="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-mist-200 px-4 py-3">
          <dt class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">可知进度</dt>
          <dd class="m-0 text-ui text-mist-700">第 {{ characterDetail.character.revealedAt }} {{ unitName }}</dd>
        </div>
        <div class="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-mist-200 px-4 py-3">
          <dt class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">重要度</dt>
          <dd class="m-0 text-ui text-mist-700">{{ characterDetail.character.importance }} / 3</dd>
        </div>
      </dl>
      <section v-if="characterDetail.faction?.description" class="grid gap-2 border-b border-mist-300 bg-mist-100 px-4 py-4">
        <h4 class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">阵营说明</h4>
        <p class="text-ui leading-6 text-mist-600">{{ characterDetail.faction.description }}</p>
      </section>
    </article>

    <article v-else-if="status === 'ready' && relationshipDetail" class="grid">
      <div class="grid gap-1 border-b border-mist-300 px-4 pb-4 pt-5">
        <span class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">{{ relationTypeLabels[relationshipDetail.relationship.type] }}</span>
        <h3 class="font-serif text-[clamp(1.55rem,3vw,2.15rem)] font-semibold leading-tight text-mist-950">{{ relationshipDetail.relationship.label }}</h3>
        <p class="text-ui text-mist-600">
          {{ relationshipDetail.source.name }}
          {{ relationshipDetail.relationship.directed ? '→' : '—' }}
          {{ relationshipDetail.target.name }}
        </p>
      </div>
      <p v-if="relationshipDetail.relationship.summary" class="border-b border-mist-300 px-4 py-4 leading-7 text-mist-700">
        {{ relationshipDetail.relationship.summary }}
      </p>
      <dl class="m-0">
        <div class="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-mist-200 px-4 py-3">
          <dt class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">关系类型</dt>
          <dd class="m-0 text-ui text-mist-700">{{ relationTypeLabels[relationshipDetail.relationship.type] }}</dd>
        </div>
        <div class="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-mist-200 px-4 py-3">
          <dt class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">关系方向</dt>
          <dd class="m-0 text-ui text-mist-700">{{ relationshipDetail.relationship.directed ? '有方向' : '无方向' }}</dd>
        </div>
        <div class="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-mist-200 px-4 py-3">
          <dt class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">活跃时间</dt>
          <dd class="m-0 text-ui text-mist-700">
            第 {{ relationshipDetail.relationship.activeFrom }} {{ unitName }}
            <template v-if="relationshipDetail.relationship.activeTo">
              至第 {{ relationshipDetail.relationship.activeTo }} {{ unitName }}
            </template>
            <template v-else>起</template>
          </dd>
        </div>
        <div class="grid grid-cols-[6.5rem_1fr] gap-3 border-b border-mist-200 px-4 py-3">
          <dt class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">可知进度</dt>
          <dd class="m-0 text-ui text-mist-700">第 {{ relationshipDetail.relationship.revealedAt }} {{ unitName }}</dd>
        </div>
      </dl>
      <section class="grid gap-2 border-b border-mist-300 bg-mist-100 px-4 py-4" data-evidence-empty>
        <h4 class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">来源与依据</h4>
        <p class="text-ui leading-6 text-mist-600">当前公开版本尚未提供可核验来源。后续版本可在此补充带标签的出处。</p>
      </section>
    </article>
  </aside>
</template>
