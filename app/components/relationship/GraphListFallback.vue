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
  <section class="graph-list" aria-labelledby="graph-list-heading">
    <header class="graph-list__header">
      <p>语义视图 · Accessible index</p>
      <h2 id="graph-list-heading">当前可见关系索引</h2>
    </header>

    <section class="graph-list__section" aria-labelledby="graph-list-characters">
      <div class="graph-list__section-label">
        <h3 id="graph-list-characters">人物</h3>
        <span>{{ graph.characters.length }}</span>
      </div>
      <p v-if="graph.characters.length === 0" class="graph-list__empty">
        当前筛选没有可列出的人物。
      </p>
      <ul v-else>
        <li v-for="character in graph.characters" :key="character.key">
          <button
            type="button"
            :data-character-key="character.key"
            :aria-label="`查看人物 ${character.name} 的详情`"
            :aria-pressed="selection?.kind === 'character' && selection.key === character.key"
            @click="emit('select', { kind: 'character', key: character.key })"
          >
            <span>
              <strong>{{ character.name }}</strong>
              <small v-if="character.aliases.length">{{ character.aliases.join('、') }}</small>
            </span>
            <span>第 {{ character.introducedAt }} {{ unitName }}出现</span>
          </button>
        </li>
      </ul>
    </section>

    <section class="graph-list__section" aria-labelledby="graph-list-relationships">
      <div class="graph-list__section-label">
        <h3 id="graph-list-relationships">关系</h3>
        <span>{{ graph.relationships.length }}</span>
      </div>
      <p v-if="graph.relationships.length === 0" class="graph-list__empty">
        当前没有可列出的关系。
      </p>
      <ul v-else>
        <li v-for="relationship in graph.relationships" :key="relationship.key">
          <button
            type="button"
            :data-relationship-key="relationship.key"
            :aria-label="`查看 ${endpointName(relationship.sourceKey)} 与 ${endpointName(relationship.targetKey)} 的关系：${relationship.label}`"
            :aria-pressed="selection?.kind === 'relationship' && selection.key === relationship.key"
            @click="emit('select', { kind: 'relationship', key: relationship.key })"
          >
            <span>
              <strong>{{ relationship.label }}</strong>
              <small>
                {{ endpointName(relationship.sourceKey) }}
                {{ relationship.directed ? '→' : '—' }}
                {{ endpointName(relationship.targetKey) }}
              </small>
            </span>
            <span>第 {{ relationship.revealedAt }} {{ unitName }}可知</span>
          </button>
        </li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.graph-list {
  height: 100%;
  overflow: auto;
  background: #f7f9fc;
  color: #172033;
}

.graph-list__header {
  padding: 1rem;
  border-bottom: 1px solid #172033;
}

.graph-list__header p,
.graph-list__section-label,
.graph-list button > span:last-child {
  color: #64748b;
  font: 600 0.65rem/1.2 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}

.graph-list__header h2 {
  margin-top: 0.3rem;
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: 1.35rem;
  font-weight: 600;
}

.graph-list__section-label {
  display: flex;
  justify-content: space-between;
  padding: 0.55rem 1rem;
  border-bottom: 1px solid #cbd5e1;
}

.graph-list__section-label h3 {
  font: inherit;
}

.graph-list ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.graph-list li {
  border-bottom: 1px solid #cbd5e1;
}

.graph-list button {
  display: grid;
  width: 100%;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 1rem;
  padding: 0.8rem 1rem;
  color: inherit;
  text-align: left;
}

.graph-list button > span:first-child {
  display: grid;
  min-width: 0;
  gap: 0.2rem;
}

.graph-list button strong {
  font-family: Songti SC, STSong, Noto Serif CJK SC, Source Han Serif SC, serif;
  font-size: 1.05rem;
}

.graph-list button small {
  overflow: hidden;
  color: #475569;
  font-size: 0.76rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.graph-list button:hover,
.graph-list button:focus-visible,
.graph-list button[aria-pressed="true"] {
  background: #e8eefc;
  outline: 2px solid #2563eb;
  outline-offset: -2px;
}

.graph-list__empty {
  padding: 1.4rem 1rem;
  border-bottom: 1px solid #cbd5e1;
  color: #475569;
  font-size: 0.84rem;
}

@media (max-width: 34rem) {
  .graph-list button {
    grid-template-columns: 1fr;
    gap: 0.35rem;
  }
}
</style>
