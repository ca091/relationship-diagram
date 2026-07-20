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
    class="graph-details"
    data-graph-details
    role="region"
    :aria-labelledby="headingId"
    aria-live="polite"
    @keydown.esc.stop.prevent="emit('close')"
  >
    <header class="graph-details__header">
      <div>
        <p>公开版本 · Entity record</p>
        <h2
          :id="headingId"
          ref="detailHeading"
          data-detail-heading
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

    <div v-if="status === 'loading'" class="graph-details__state">
      <UIcon name="i-lucide-loader-circle" class="graph-details__spinner" />
      <strong>正在读取公开详情…</strong>
    </div>

    <div v-else-if="status === 'not-found'" class="graph-details__state" role="alert">
      <strong>没有找到这条公开详情</strong>
      <p>它可能不在当前公开版本中。</p>
    </div>

    <div v-else-if="status === 'invalid'" class="graph-details__state" role="alert">
      <strong>详情数据无法识别</strong>
      <p>服务返回的数据与公开详情格式不一致。</p>
    </div>

    <div v-else-if="status === 'stale'" class="graph-details__state" role="alert">
      <strong>公开版本已更新</strong>
      <p>正在重新读取最新关系图，请稍后重新选择人物或关系。</p>
    </div>

    <div v-else-if="status === 'error'" class="graph-details__state" role="alert">
      <strong>详情暂时无法读取</strong>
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

    <article v-else-if="status === 'ready' && characterDetail" class="graph-details__record">
      <div class="graph-details__identity">
        <span>人物</span>
        <h3>{{ characterDetail.character.name }}</h3>
        <p v-if="characterDetail.character.aliases.length">
          别名：{{ characterDetail.character.aliases.join('、') }}
        </p>
      </div>
      <p class="graph-details__summary">{{ characterDetail.character.summary }}</p>
      <dl>
        <div>
          <dt>阵营</dt>
          <dd>{{ characterDetail.faction?.name ?? '未标注' }}</dd>
        </div>
        <div>
          <dt>初次出现</dt>
          <dd>第 {{ characterDetail.character.introducedAt }} {{ unitName }}</dd>
        </div>
        <div>
          <dt>可知进度</dt>
          <dd>第 {{ characterDetail.character.revealedAt }} {{ unitName }}</dd>
        </div>
        <div>
          <dt>重要度</dt>
          <dd>{{ characterDetail.character.importance }} / 3</dd>
        </div>
      </dl>
      <section v-if="characterDetail.faction?.description" class="graph-details__note">
        <h4>阵营说明</h4>
        <p>{{ characterDetail.faction.description }}</p>
      </section>
    </article>

    <article v-else-if="status === 'ready' && relationshipDetail" class="graph-details__record">
      <div class="graph-details__identity">
        <span>{{ relationTypeLabels[relationshipDetail.relationship.type] }}</span>
        <h3>{{ relationshipDetail.relationship.label }}</h3>
        <p>
          {{ relationshipDetail.source.name }}
          {{ relationshipDetail.relationship.directed ? '→' : '—' }}
          {{ relationshipDetail.target.name }}
        </p>
      </div>
      <p v-if="relationshipDetail.relationship.summary" class="graph-details__summary">
        {{ relationshipDetail.relationship.summary }}
      </p>
      <dl>
        <div>
          <dt>关系类型</dt>
          <dd>{{ relationTypeLabels[relationshipDetail.relationship.type] }}</dd>
        </div>
        <div>
          <dt>关系方向</dt>
          <dd>{{ relationshipDetail.relationship.directed ? '有方向' : '无方向' }}</dd>
        </div>
        <div>
          <dt>活跃时间</dt>
          <dd>
            第 {{ relationshipDetail.relationship.activeFrom }} {{ unitName }}
            <template v-if="relationshipDetail.relationship.activeTo">
              至第 {{ relationshipDetail.relationship.activeTo }} {{ unitName }}
            </template>
            <template v-else>起</template>
          </dd>
        </div>
        <div>
          <dt>可知进度</dt>
          <dd>第 {{ relationshipDetail.relationship.revealedAt }} {{ unitName }}</dd>
        </div>
      </dl>
      <section class="graph-details__note" data-evidence-empty>
        <h4>来源与依据</h4>
        <p>当前公开版本尚未提供可核验来源。后续版本可在此补充带标签的出处。</p>
      </section>
    </article>
  </aside>
</template>

<style scoped>
.graph-details {
  --drawer-safe-area-bottom: 0px;

  position: relative;
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: auto;
  border-left: 1px solid #172033;
  background: #fff;
  color: #172033;
}

.graph-details__header {
  position: sticky;
  z-index: 1;
  top: 0;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.85rem 1rem;
  border-bottom: 1px solid #cbd5e1;
  background: rgb(255 255 255 / 96%);
}

.graph-details__header p,
.graph-details__identity > span,
.graph-details dt,
.graph-details__note h4 {
  color: #64748b;
  font: 600 0.65rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  letter-spacing: 0.09em;
  text-transform: uppercase;
}

.graph-details__header h2 {
  margin-top: 0.25rem;
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: 1.25rem;
  font-weight: 600;
}

.graph-details__state {
  display: grid;
  margin: auto 0;
  gap: 0.55rem;
  padding: 1.5rem 1rem;
  color: #475569;
}

.graph-details__state strong {
  color: #172033;
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: 1.1rem;
}

.graph-details__spinner {
  animation: spin 1s linear infinite;
}

.graph-details__record {
  display: grid;
}

.graph-details__identity {
  display: grid;
  gap: 0.35rem;
  padding: 1.3rem 1rem 1rem;
  border-bottom: 1px solid #cbd5e1;
}

.graph-details__identity h3 {
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: clamp(1.55rem, 3vw, 2.15rem);
  font-weight: 600;
  line-height: 1.1;
}

.graph-details__identity p {
  color: #475569;
  font-size: 0.8rem;
}

.graph-details__summary {
  padding: 1rem;
  border-bottom: 1px solid #cbd5e1;
  color: #334155;
  line-height: 1.75;
}

.graph-details dl {
  margin: 0;
}

.graph-details dl div {
  display: grid;
  grid-template-columns: 6.5rem 1fr;
  gap: 0.8rem;
  padding: 0.7rem 1rem;
  border-bottom: 1px solid #e2e8f0;
}

.graph-details dd {
  margin: 0;
  color: #334155;
  font-size: 0.82rem;
}

.graph-details__note {
  display: grid;
  gap: 0.45rem;
  padding: 1rem;
  border-bottom: 1px solid #cbd5e1;
  background: #f7f9fc;
}

.graph-details__note p {
  color: #475569;
  font-size: 0.8rem;
  line-height: 1.6;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 48rem) {
  .graph-details {
    --drawer-safe-area-bottom: env(safe-area-inset-bottom);

    position: fixed;
    z-index: 40;
    inset: auto 0 0;
    max-height: min(72vh, 38rem);
    border-top: 2px solid #172033;
    border-left: 0;
    box-shadow: 0 -18px 45px rgb(23 32 51 / 18%);
    overscroll-behavior: contain;
    padding-bottom: var(--drawer-safe-area-bottom);
  }
}

@media (prefers-reduced-motion: reduce) {
  .graph-details__spinner { animation: none; }
}
</style>
