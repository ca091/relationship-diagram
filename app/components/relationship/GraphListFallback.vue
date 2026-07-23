<script setup lang="ts">
import { computed } from 'vue'

import type { ProjectedGraph } from '../../features/graph/graph.schema'
import type { GraphSelection } from '../../features/graph/selection'

const props = defineProps<{
  graph: ProjectedGraph
  unitType: 'episode' | 'chapter'
  selection?: GraphSelection
}>()

const emit = defineEmits<{ select: [selection: GraphSelection] }>()

const characterNames = computed(() => new Map(
  props.graph.characters.map(character => [character.key, character.name])
))

const endpointName = (key: string) => characterNames.value.get(key) ?? '未知人物'
const unitName = computed(() => props.unitType === 'episode' ? '集' : '章')
</script>

<template>
  <section class="graph-list h-full overflow-auto bg-mist-100 text-mist-900" aria-labelledby="graph-list-heading">
    <header class="border-b border-mist-400 px-4 py-4">
      <p class="font-mono text-caption font-semibold uppercase tracking-[0.09em] text-mist-600">语义视图 · Accessible index</p>
      <h2 id="graph-list-heading" class="mt-1 font-serif text-title font-semibold text-mist-950">当前可见关系索引</h2>
    </header>

    <section aria-labelledby="graph-list-characters">
      <div class="flex justify-between border-b border-mist-300 px-4 py-2 font-mono text-caption font-semibold uppercase tracking-[0.07em] text-mist-600">
        <h3 id="graph-list-characters">人物</h3>
        <span>{{ graph.characters.length }}</span>
      </div>
      <p v-if="graph.characters.length === 0" class="border-b border-mist-300 px-4 py-6 text-ui text-mist-600">
        当前筛选没有可列出的人物。
      </p>
      <ul v-else class="m-0 list-none p-0">
        <li v-for="character in graph.characters" :key="character.key" class="border-b border-mist-300">
          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            block
            class="grid min-h-16 w-full grid-cols-1 items-center justify-stretch gap-1 rounded-none px-4 py-3 text-left text-mist-900 ring-inset hover:bg-celadon-100 focus-visible:ring-2 focus-visible:ring-celadon-600 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4"
            :class="selection?.kind === 'character' && selection.key === character.key ? 'bg-celadon-100 ring-2 ring-celadon-600' : ''"
            :data-character-key="character.key"
            :aria-label="`查看人物 ${character.name} 的详情`"
            :aria-pressed="selection?.kind === 'character' && selection.key === character.key"
            @click="emit('select', { kind: 'character', key: character.key })"
          >
            <span class="grid min-w-0 gap-1">
              <strong class="font-serif text-lg">{{ character.name }}</strong>
              <small v-if="character.aliases.length" class="truncate text-ui text-mist-600">{{ character.aliases.join('、') }}</small>
            </span>
            <span class="font-mono text-caption font-semibold uppercase tracking-[0.07em] text-mist-600">第 {{ character.introducedAt }} {{ unitName }}出现</span>
          </UButton>
        </li>
      </ul>
    </section>

    <section aria-labelledby="graph-list-relationships">
      <div class="flex justify-between border-b border-mist-300 px-4 py-2 font-mono text-caption font-semibold uppercase tracking-[0.07em] text-mist-600">
        <h3 id="graph-list-relationships">关系</h3>
        <span>{{ graph.relationships.length }}</span>
      </div>
      <p v-if="graph.relationships.length === 0" class="border-b border-mist-300 px-4 py-6 text-ui text-mist-600">
        当前没有可列出的关系。
      </p>
      <ul v-else class="m-0 list-none p-0">
        <li v-for="relationship in graph.relationships" :key="relationship.key" class="border-b border-mist-300">
          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            block
            class="grid min-h-16 w-full grid-cols-1 items-center justify-stretch gap-1 rounded-none px-4 py-3 text-left text-mist-900 ring-inset hover:bg-celadon-100 focus-visible:ring-2 focus-visible:ring-celadon-600 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4"
            :class="selection?.kind === 'relationship' && selection.key === relationship.key ? 'bg-celadon-100 ring-2 ring-celadon-600' : ''"
            :data-relationship-key="relationship.key"
            :aria-label="`查看 ${endpointName(relationship.sourceKey)} 与 ${endpointName(relationship.targetKey)} 的关系：${relationship.label}`"
            :aria-pressed="selection?.kind === 'relationship' && selection.key === relationship.key"
            @click="emit('select', { kind: 'relationship', key: relationship.key })"
          >
            <span class="grid min-w-0 gap-1">
              <strong class="font-serif text-lg">{{ relationship.label }}</strong>
              <small class="truncate text-ui text-mist-600">
                {{ endpointName(relationship.sourceKey) }}
                {{ relationship.directed ? '→' : '—' }}
                {{ endpointName(relationship.targetKey) }}
              </small>
            </span>
            <span class="font-mono text-caption font-semibold uppercase tracking-[0.07em] text-mist-600">第 {{ relationship.revealedAt }} {{ unitName }}可知</span>
          </UButton>
        </li>
      </ul>
    </section>
  </section>
</template>
