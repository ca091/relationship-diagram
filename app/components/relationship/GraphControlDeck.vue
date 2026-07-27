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
  'relayout': []
}>()

const borderlessFieldUi = {
  base: 'border-0 bg-transparent ring-0 shadow-none focus-visible:ring-2 focus-visible:ring-celadon-500/40'
}
const popoverCheckboxGroupUi = {
  fieldset: 'flex flex-row flex-wrap items-start gap-x-4 gap-y-2',
  legend: 'basis-full mb-1 font-mono text-caption font-semibold text-mist-500',
  item: 'max-w-full flex-none',
  wrapper: 'ms-1.5 w-auto min-w-0',
  label: 'break-words font-normal text-mist-700'
}
const filterPopoverUi = {
  content: 'max-h-80 w-64 overflow-y-auto p-3'
}
const characterDropdownUi = {
  content: 'w-64'
}
const unitName = computed(() => props.unitType === 'episode' ? '集' : '章')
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

const labelSliderThumb = (component: unknown) => {
  if (!component || typeof component !== 'object' || !('$el' in component)) return
  const root = component.$el
  if (!(root instanceof HTMLElement)) return
  root.querySelector<HTMLElement>('[data-slot="thumb"]')?.setAttribute('aria-label', '阅读进度')
}

const selectCharacter = (value: unknown) => {
  if (typeof value === 'string' && value) emit('select-character', value)
}

const characterMenuItems = computed(() => props.characters.map(character => ({
  label: character.name,
  description: character.aliases.join('、') || undefined,
  icon: 'i-lucide-user',
  onSelect: () => selectCharacter(character.key)
})))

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
  <section
      data-control-summary
      class="pointer-events-auto flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-1 text-ui text-mist-700"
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
      <span class="text-mist-500">v{{ revisionVersion }}</span>
    </section>

    <section
        data-fixed-reading
        class="flex min-w-max flex-none items-center gap-2"
        aria-label="阅读边界"
    >
      <template v-if="mode === 'progress'">
        <USlider
            :ref="labelSliderThumb"
            class="w-24 flex-none"
            :model-value="unit"
            :min="1"
            :max="totalUnits"
            :step="1"
            size="xs"
            aria-label="阅读进度"
            @update:model-value="updateUnit"
        />
        <UInputNumber
            class="w-20 shrink-0"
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
      <UTooltip text="自动整理布局">
        <UButton
            data-relayout
            color="neutral"
            variant="link"
            size="xs"
            icon="i-lucide-wand-sparkles"
            aria-label="自动整理布局"
            @click="emit('relayout')"
        />
      </UTooltip>
    </section>

    <section
        data-content-exploration
        class="flex min-w-max items-center gap-0.5"
        aria-label="内容探索"
    >
      <UDropdownMenu
          :items="characterMenuItems"
          :filter="{ placeholder: '搜索人物…', icon: 'i-lucide-search', variant: 'none' }"
          :filter-fields="['label', 'description']"
          :content="{ align: 'end', sideOffset: 6 }"
          size="xs"
          :ui="characterDropdownUi"
      >
        <UButton
            data-character-search
            :color="focusCharacterKey ? 'primary' : 'neutral'"
            variant="link"
            size="xs"
            icon="i-lucide-search"
            label="人物"
            trailing-icon="i-lucide-chevron-down"
            aria-label="选择人物"
        />
      </UDropdownMenu>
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
      <UPopover
          v-if="factionOptions.length"
          :content="{ align: 'end', sideOffset: 6 }"
          :ui="filterPopoverUi"
      >
        <UButton
            data-faction-filter
            :color="factionKeys.length ? 'primary' : 'neutral'"
            variant="link"
            size="xs"
            icon="i-lucide-users-round"
            label="阵营"
            trailing-icon="i-lucide-chevron-down"
            :aria-label="`筛选阵营，已选 ${factionKeys.length} 项`"
        />
        <template #content>
          <UCheckboxGroup
              data-faction-options
              legend="阵营"
              orientation="horizontal"
              size="sm"
              :model-value="[...factionKeys]"
              :items="factionOptions"
              value-key="value"
              label-key="label"
              :ui="popoverCheckboxGroupUi"
              @update:model-value="updateFactionKeys"
          />
        </template>
      </UPopover>
      <UPopover
          :content="{ align: 'end', sideOffset: 6 }"
          :ui="filterPopoverUi"
      >
        <UButton
            data-relationship-filter
            :color="relationshipTypes.length ? 'primary' : 'neutral'"
            variant="link"
            size="xs"
            icon="i-lucide-git-compare-arrows"
            label="关系"
            trailing-icon="i-lucide-chevron-down"
            :aria-label="`筛选关系，已选 ${relationshipTypes.length} 项`"
        />
        <template #content>
          <UCheckboxGroup
              data-relationship-options
              legend="关系"
              orientation="horizontal"
              size="sm"
              :model-value="[...relationshipTypes]"
              :items="relationshipOptions"
              value-key="value"
              label-key="label"
              :ui="popoverCheckboxGroupUi"
              @update:model-value="updateRelationshipTypes"
          />
        </template>
      </UPopover>
    </section>
  </section>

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
