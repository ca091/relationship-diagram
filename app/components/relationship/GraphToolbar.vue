<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'

import type {
  Character,
  Faction,
  RelationshipType
} from '../../features/graph/graph.schema'

const props = defineProps<{
  search: string
  characters: readonly Pick<Character, 'key' | 'name' | 'aliases'>[]
  factions: readonly Pick<Faction, 'key' | 'name'>[]
  factionKeys: readonly string[]
  relationshipTypes: readonly RelationshipType[]
  layoutMode: 'faction' | 'free'
  focusCharacterKey?: string
  characterCount: number
  relationshipCount: number
}>()

const emit = defineEmits<{
  'update:search': [value: string]
  'update:faction-keys': [keys: string[]]
  'update:relationship-types': [types: RelationshipType[]]
  'update:layout-mode': [mode: 'faction' | 'free']
  'select-character': [key: string]
  'clear-focus': []
}>()

const componentId = useId()
const searchInputId = `${componentId}-character-search`
const searchResultsId = `${componentId}-character-results`
const searchAnnouncementId = `${componentId}-character-announcement`
const activeSearchIndex = ref(-1)
const searchDismissed = ref(false)

const relationOptions: readonly { value: RelationshipType, label: string }[] = [
  { value: 'family', label: '亲属' },
  { value: 'romance', label: '情感' },
  { value: 'friend', label: '朋友' },
  { value: 'enemy', label: '对立' },
  { value: 'mentor', label: '师生' },
  { value: 'loyalty', label: '效忠' },
  { value: 'control', label: '控制' },
  { value: 'other', label: '其他' }
]

const searchResults = computed(() => {
  const needle = props.search.trim().toLocaleLowerCase()
  if (!needle) return []
  return props.characters.filter(character => (
    character.name.toLocaleLowerCase().includes(needle)
    || character.key.toLocaleLowerCase().includes(needle)
    || character.aliases.some(alias => alias.toLocaleLowerCase().includes(needle))
  )).slice(0, 5)
})

const searchAnnouncement = computed(() => {
  if (!props.search.trim()) return ''
  return searchResults.value.length > 0
    ? `找到 ${searchResults.value.length} 个人物。`
    : '没有匹配人物。'
})

const searchIsOpen = computed(() => (
  Boolean(props.search.trim() && searchResults.value.length) && !searchDismissed.value
))
const activeDescendant = computed(() => (
  searchIsOpen.value && activeSearchIndex.value >= 0
    ? `${searchResultsId}-option-${activeSearchIndex.value}`
    : undefined
))

watch(() => props.search, () => {
  activeSearchIndex.value = -1
  searchDismissed.value = false
})

watch(searchResults, (results) => {
  if (activeSearchIndex.value >= results.length) activeSearchIndex.value = results.length - 1
})

const handleSearchKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    activeSearchIndex.value = -1
    searchDismissed.value = true
    emit('update:search', '')
    return
  }

  if (searchResults.value.length === 0) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    searchDismissed.value = false
    activeSearchIndex.value = (activeSearchIndex.value + 1) % searchResults.value.length
    return
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault()
    searchDismissed.value = false
    activeSearchIndex.value = activeSearchIndex.value <= 0
      ? searchResults.value.length - 1
      : activeSearchIndex.value - 1
    return
  }

  if (event.key === 'Enter' && activeSearchIndex.value >= 0) {
    event.preventDefault()
    const character = searchResults.value[activeSearchIndex.value]
    if (character) emit('select-character', character.key)
  }
}

const toggleFaction = (key: string, checked: boolean | 'indeterminate') => {
  const next = new Set(props.factionKeys)
  if (checked === true) next.add(key)
  else next.delete(key)
  emit('update:faction-keys', [...next])
}

const toggleRelationshipType = (type: RelationshipType, checked: boolean | 'indeterminate') => {
  const next = new Set(props.relationshipTypes)
  if (checked === true) next.add(type)
  else next.delete(type)
  emit('update:relationship-types', [...next])
}
</script>

<template>
  <section class="graph-toolbar" aria-label="关系图筛选与布局">
    <div class="graph-toolbar__search">
      <label :for="searchInputId">查找人物</label>
      <UInput
        :id="searchInputId"
        :model-value="search"
        icon="i-lucide-search"
        placeholder="输入姓名或别名"
        autocomplete="off"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="searchIsOpen"
        :aria-controls="search.trim() ? searchResultsId : undefined"
        :aria-describedby="searchAnnouncementId"
        :aria-activedescendant="activeDescendant"
        @update:model-value="value => emit('update:search', String(value ?? ''))"
        @keydown="handleSearchKeydown"
      />
      <div
        v-if="searchIsOpen"
        :id="searchResultsId"
        class="graph-toolbar__results"
        role="listbox"
        aria-label="人物搜索结果"
      >
        <button
          v-for="(character, index) in searchResults"
          :id="`${searchResultsId}-option-${index}`"
          :key="character.key"
          type="button"
          role="option"
          :aria-selected="activeSearchIndex === index || focusCharacterKey === character.key"
          @mouseenter="activeSearchIndex = index"
          @click="emit('select-character', character.key)"
        >
          {{ character.name }}
        </button>
      </div>
      <span v-else-if="search" class="graph-toolbar__no-result" aria-hidden="true">没有匹配人物</span>
      <p
        :id="searchAnnouncementId"
        class="graph-toolbar__announcement"
        aria-live="polite"
      >
        {{ searchAnnouncement }}
      </p>
    </div>

    <fieldset v-if="factions.length" class="graph-toolbar__filters">
      <legend>阵营</legend>
      <UCheckbox
        v-for="faction in factions"
        :key="faction.key"
        :model-value="factionKeys.includes(faction.key)"
        :label="faction.name"
        @update:model-value="value => toggleFaction(faction.key, value)"
      />
    </fieldset>

    <fieldset class="graph-toolbar__filters graph-toolbar__filters--relations">
      <legend>关系类型</legend>
      <UCheckbox
        v-for="option in relationOptions"
        :key="option.value"
        :model-value="relationshipTypes.includes(option.value)"
        :label="option.label"
        @update:model-value="value => toggleRelationshipType(option.value, value)"
      />
    </fieldset>

    <div class="graph-toolbar__layout">
      <span>布局</span>
      <div role="group" aria-label="关系图布局">
        <UButton
          size="xs"
          color="neutral"
          :variant="layoutMode === 'faction' ? 'solid' : 'ghost'"
          :aria-pressed="layoutMode === 'faction'"
          @click="emit('update:layout-mode', 'faction')"
        >
          阵营
        </UButton>
        <UButton
          size="xs"
          color="neutral"
          :variant="layoutMode === 'free' ? 'solid' : 'ghost'"
          :aria-pressed="layoutMode === 'free'"
          @click="emit('update:layout-mode', 'free')"
        >
          自由
        </UButton>
      </div>
    </div>

    <div class="graph-toolbar__status" aria-live="polite">
      <span>{{ characterCount }} 人</span>
      <span>{{ relationshipCount }} 条关系</span>
      <UButton
        v-if="focusCharacterKey"
        color="primary"
        variant="soft"
        size="xs"
        icon="i-lucide-x"
        @click="emit('clear-focus')"
      >
        清除人物聚焦
      </UButton>
    </div>
  </section>
</template>

<style scoped>
.graph-toolbar {
  position: relative;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0.85rem 1.25rem;
  padding: 0.85rem 1rem;
  border: 1px solid #cbd5e1;
  border-top: 0;
  background: #f7f9fc;
  color: #172033;
}

.graph-toolbar label,
.graph-toolbar legend,
.graph-toolbar__layout > span {
  color: #334155;
  font-size: 0.68rem;
  font-weight: 650;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.graph-toolbar__search {
  position: relative;
  display: grid;
  min-width: min(100%, 14rem);
  gap: 0.35rem;
}

.graph-toolbar__results {
  position: absolute;
  top: calc(100% + 0.25rem);
  left: 0;
  display: grid;
  width: 100%;
  border: 1px solid #cbd5e1;
  background: #fff;
  box-shadow: 0 10px 24px rgb(23 32 51 / 10%);
}

.graph-toolbar__results button {
  padding: 0.55rem 0.75rem;
  color: #172033;
  text-align: left;
}

.graph-toolbar__results button:hover,
.graph-toolbar__results button:focus-visible {
  background: #e8eefc;
  outline: 2px solid #2563eb;
  outline-offset: -2px;
}

.graph-toolbar__no-result {
  color: #64748b;
  font-size: 0.75rem;
}

.graph-toolbar__announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.graph-toolbar__filters {
  display: flex;
  flex-wrap: wrap;
  max-width: 28rem;
  gap: 0.4rem 0.8rem;
  padding: 0;
  border: 0;
}

.graph-toolbar__filters legend {
  width: 100%;
  margin-bottom: 0.25rem;
}

.graph-toolbar__filters--relations {
  flex: 1 1 19rem;
}

.graph-toolbar__layout {
  display: grid;
  gap: 0.35rem;
}

.graph-toolbar__layout > div {
  display: flex;
}

.graph-toolbar__status {
  display: flex;
  min-height: 2rem;
  margin-left: auto;
  align-items: center;
  gap: 0.65rem;
  color: #334155;
  font: 500 0.72rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

@media (max-width: 42rem) {
  .graph-toolbar__search,
  .graph-toolbar__filters,
  .graph-toolbar__status {
    width: 100%;
    max-width: none;
  }

  .graph-toolbar__status {
    margin-left: 0;
  }
}
</style>
