<script setup lang="ts">
import { computed } from 'vue'

import {
  relationshipTypeSchema,
  type Character,
  type Faction,
  type RelationshipType
} from '../../features/graph/graph.schema'

type DisplayMode = 'graph' | 'list'
type LayoutMode = 'faction' | 'free'

const props = defineProps<{
  revisionVersion: number
  unitType: 'episode' | 'chapter'
  totalUnits: number
  mode: 'progress' | 'full'
  unit: number
  confirmationPending: boolean
  characters: readonly Pick<Character, 'key' | 'name' | 'aliases'>[]
  factions: readonly Pick<Faction, 'key' | 'name'>[]
  factionKeys: readonly string[]
  relationshipTypes: readonly RelationshipType[]
  layoutMode: LayoutMode
  focusCharacterKey?: string
  characterCount: number
  relationshipCount: number
  displayMode: DisplayMode
}>()

const emit = defineEmits<{
  'update:unit': [unit: number]
  'request-full': []
  'confirm-full': []
  'cancel-full': []
  'return-progress': []
  'update:faction-keys': [keys: string[]]
  'update:relationship-types': [types: RelationshipType[]]
  'update:layout-mode': [mode: LayoutMode]
  'update:display-mode': [mode: DisplayMode]
  'select-character': [key: string]
  'clear-focus': []
  'fit': []
}>()

const borderlessFieldUi = {
  base: 'border-0 bg-transparent ring-0 shadow-none focus-visible:ring-2 focus-visible:ring-celadon-500/40'
}
const unitName = computed(() => props.unitType === 'episode' ? '集' : '章')
const activeFilterCount = computed(() => (
  props.factionKeys.length
  + props.relationshipTypes.length
  + (props.focusCharacterKey ? 1 : 0)
))
const characterOptions = computed(() => props.characters.map(character => ({
  label: character.name,
  value: character.key,
  description: character.aliases.join('、')
})))
const factionOptions = computed(() => props.factions.map(faction => ({
  label: faction.name,
  value: faction.key
})))
const relationshipOptions: { label: string, value: RelationshipType }[] = [
  { value: 'family', label: '亲属' },
  { value: 'romance', label: '情感' },
  { value: 'friend', label: '朋友' },
  { value: 'enemy', label: '对立' },
  { value: 'mentor', label: '师生' },
  { value: 'loyalty', label: '效忠' },
  { value: 'control', label: '控制' },
  { value: 'other', label: '其他' }
]

const updateUnit = (value: number | number[] | undefined) => {
  const next = Array.isArray(value) ? value[0] : value
  if (typeof next !== 'number' || !Number.isFinite(next)) return
  emit('update:unit', Math.min(props.totalUnits, Math.max(1, Math.round(next))))
}

const updateRange = (event: Event) => {
  const target = event.currentTarget
  if (target instanceof HTMLInputElement) updateUnit(target.valueAsNumber)
}

const selectCharacter = (value: unknown) => {
  if (typeof value === 'string' && value) emit('select-character', value)
}

const updateFactionKeys = (value: unknown) => {
  const allowed = new Set(props.factions.map(faction => faction.key))
  const keys = Array.isArray(value)
    ? value.filter((key): key is string => typeof key === 'string' && allowed.has(key))
    : []
  emit('update:faction-keys', [...new Set(keys)])
}

const updateRelationshipTypes = (value: unknown) => {
  const types = Array.isArray(value)
    ? value.flatMap((type) => {
        const parsed = relationshipTypeSchema.safeParse(type)
        return parsed.success ? [parsed.data] : []
      })
    : []
  emit('update:relationship-types', [...new Set(types)])
}

const handleModalOpen = (open: boolean) => {
  if (!open && props.confirmationPending) emit('cancel-full')
}
</script>

<template>
  <div class="pointer-events-auto min-w-0 flex-1">
    <section
      data-control-summary
      class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-1 text-ui text-mist-700"
      aria-label="关系图工具"
    >
      <section
        data-fixed-information
        class="flex min-w-max items-center gap-2 font-mono text-caption"
        aria-label="当前图谱状态"
      >
        <span class="inline-flex items-center gap-1 font-semibold text-celadon-700">
          <UIcon :name="mode === 'full' ? 'i-lucide-eye' : 'i-lucide-gauge'" class="size-4" />
          {{ mode === 'full' ? '完整关系' : `进度 ${unit} / ${totalUnits}` }}
        </span>
        <span class="inline-flex items-center gap-1">
          <UIcon name="i-lucide-users" class="size-4" />
          {{ characterCount }} 人
        </span>
        <span class="inline-flex items-center gap-1">
          <UIcon name="i-lucide-git-branch" class="size-4" />
          {{ relationshipCount }} 条关系
        </span>
        <span v-if="activeFilterCount" class="inline-flex items-center gap-1 text-celadon-700">
          <UIcon name="i-lucide-list-filter" class="size-4" />
          {{ activeFilterCount }}
        </span>
        <span class="text-mist-500">v{{ revisionVersion }}</span>
      </section>

      <section
        data-fixed-reading
        class="flex min-w-56 flex-1 items-center gap-2 sm:max-w-xs"
        aria-label="阅读边界"
      >
        <template v-if="mode === 'progress'">
          <input
            class="h-6 min-w-20 flex-1 cursor-pointer accent-celadon-600 outline-none focus-visible:ring-2 focus-visible:ring-celadon-500/40"
            type="range"
            :value="unit"
            :min="1"
            :max="totalUnits"
            :step="1"
            aria-label="阅读进度"
            @input="updateRange"
          >
          <UInputNumber
            class="w-16 shrink-0"
            :model-value="unit"
            :min="1"
            :max="totalUnits"
            :step="1"
            variant="none"
            size="xs"
            aria-label="当前阅读进度"
            :ui="borderlessFieldUi"
            @update:model-value="updateUnit"
          />
          <UTooltip text="查看完整关系">
            <UButton
              data-request-full
              color="error"
              variant="link"
              size="xs"
              icon="i-lucide-eye"
              aria-label="查看完整关系"
              @click="emit('request-full')"
            />
          </UTooltip>
        </template>
        <template v-else>
          <span class="font-mono text-caption text-terracotta-700">已越过阅读进度边界</span>
          <UTooltip text="返回阅读进度">
            <UButton
              color="neutral"
              variant="link"
              size="xs"
              icon="i-lucide-shield-check"
              aria-label="返回阅读进度"
              @click="emit('return-progress')"
            />
          </UTooltip>
        </template>
      </section>

      <section
        data-fixed-display
        class="flex min-w-max items-center gap-0.5"
        aria-label="图谱展现设置"
      >
        <UTooltip text="互动关系图">
          <UButton
            data-view-graph
            :color="displayMode === 'graph' ? 'primary' : 'neutral'"
            variant="link"
            size="xs"
            icon="i-lucide-share-2"
            aria-label="互动关系图"
            :aria-pressed="displayMode === 'graph'"
            :class="displayMode === 'graph' ? 'font-bold' : ''"
            @click="emit('update:display-mode', 'graph')"
          />
        </UTooltip>
        <UTooltip text="关系列表">
          <UButton
            data-view-list
            :color="displayMode === 'list' ? 'primary' : 'neutral'"
            variant="link"
            size="xs"
            icon="i-lucide-list"
            aria-label="关系列表"
            :aria-pressed="displayMode === 'list'"
            :class="displayMode === 'list' ? 'font-bold' : ''"
            @click="emit('update:display-mode', 'list')"
          />
        </UTooltip>
        <UTooltip text="阵营布局">
          <UButton
            :color="layoutMode === 'faction' ? 'primary' : 'neutral'"
            variant="link"
            size="xs"
            icon="i-lucide-panels-top-left"
            aria-label="阵营布局"
            :aria-pressed="layoutMode === 'faction'"
            :class="layoutMode === 'faction' ? 'font-bold' : ''"
            @click="emit('update:layout-mode', 'faction')"
          />
        </UTooltip>
        <UTooltip text="自由布局">
          <UButton
            :color="layoutMode === 'free' ? 'primary' : 'neutral'"
            variant="link"
            size="xs"
            icon="i-lucide-move"
            aria-label="自由布局"
            :aria-pressed="layoutMode === 'free'"
            :class="layoutMode === 'free' ? 'font-bold' : ''"
            @click="emit('update:layout-mode', 'free')"
          />
        </UTooltip>
        <UTooltip text="自适应屏幕（F）">
          <UButton
            data-fit-graph
            color="primary"
            variant="link"
            size="xs"
            icon="i-lucide-scan"
            aria-label="自适应屏幕（F）"
            @click="emit('fit')"
          >
            <template #trailing>
              <UKbd class="border-0 bg-transparent p-0 shadow-none text-current" value="F">F</UKbd>
            </template>
          </UButton>
        </UTooltip>
      </section>

      <section
        data-content-exploration
        class="flex min-w-0 flex-1 flex-wrap items-center gap-x-1 gap-y-1 sm:flex-nowrap"
        aria-label="内容探索"
      >
        <UInputMenu
          data-character-search
          class="min-w-28 flex-1 sm:max-w-40"
          :model-value="undefined"
          :items="characterOptions"
          value-key="value"
          label-key="label"
          description-key="description"
          icon="i-lucide-search"
          placeholder="人物"
          variant="none"
          size="xs"
          aria-label="查找人物"
          :ui="borderlessFieldUi"
          reset-search-term-on-select
          @update:model-value="selectCharacter"
        />
        <USelectMenu
          v-if="factionOptions.length"
          data-faction-filter
          class="min-w-24 flex-1 sm:max-w-32"
          :model-value="[...factionKeys]"
          :items="factionOptions"
          value-key="value"
          label-key="label"
          multiple
          icon="i-lucide-users-round"
          placeholder="阵营"
          variant="none"
          size="xs"
          aria-label="筛选阵营"
          :ui="borderlessFieldUi"
          @update:model-value="updateFactionKeys"
        />
        <USelectMenu
          data-relationship-filter
          class="min-w-24 flex-1 sm:max-w-36"
          :model-value="[...relationshipTypes]"
          :items="relationshipOptions"
          value-key="value"
          label-key="label"
          multiple
          icon="i-lucide-git-compare-arrows"
          placeholder="关系"
          variant="none"
          size="xs"
          aria-label="筛选关系类型"
          :ui="borderlessFieldUi"
          @update:model-value="updateRelationshipTypes"
        />
        <UTooltip v-if="focusCharacterKey" text="清除人物聚焦">
          <UButton
            color="primary"
            variant="link"
            size="xs"
            icon="i-lucide-x"
            aria-label="清除人物聚焦"
            @click="emit('clear-focus')"
          />
        </UTooltip>
      </section>
    </section>
  </div>

  <UModal
    :open="confirmationPending"
    title="确认显示完整关系？"
    description="这会显示作品后续出现的人物和关系，可能包含关键剧情。"
    @update:open="handleModalOpen"
  >
    <template #body>
      <p class="text-body text-mist-700">
        当前安全边界是第 {{ unit }} {{ unitName }}。确认后，关系图将切换为完整作品视图。
      </p>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton color="neutral" variant="ghost" @click="emit('cancel-full')">保持当前进度</UButton>
        <UButton data-confirm-full color="error" @click="emit('confirm-full')">确认显示全部</UButton>
      </div>
    </template>
  </UModal>
</template>
