<script setup lang="ts">
import type cytoscape from 'cytoscape'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import {
  toCytoscapeElements,
  type CytoscapeLayoutMode
} from '../../features/graph/cytoscape-elements'
import { cytoscapeStyles } from '../../features/graph/cytoscape-styles'
import type { ProjectedGraph } from '../../features/graph/graph.schema'
import { loadCytoscape } from '../../features/graph/load-cytoscape'

const props = defineProps<{
  graph: ProjectedGraph
  layoutMode: CytoscapeLayoutMode
  selectedKey?: string
}>()

const emit = defineEmits<{
  'select-character': [key: string]
  'select-relationship': [key: string]
}>()

const graphContainer = ref<HTMLElement>()
const isLoading = ref(false)
const loadFailed = ref(false)
const nodeCount = ref(0)
const edgeCount = ref(0)
let graphCore: cytoscape.Core | undefined
let disposed = false
let syncingSelection = false
let lastInteraction: string | undefined

const interactionSelector = 'node.character, edge.relationship'
const interactionEvents = 'tap select'

interface InteractionTarget {
  data: (key: string) => unknown
}

const isInteractionTarget = (value: unknown): value is InteractionTarget => (
  typeof value === 'object'
  && value !== null
  && 'data' in value
  && typeof value.data === 'function'
)

const hasCompleteSavedPositions = (
  graph: ProjectedGraph,
  layoutMode: CytoscapeLayoutMode
) => Boolean(
  graph.layouts[layoutMode]
  && graph.characters.every(character => Object.hasOwn(
    graph.layouts[layoutMode]?.positions ?? {},
    character.key
  ))
)

const presetLayout: cytoscape.LayoutOptions = {
  name: 'preset',
  fit: true,
  padding: 32
}

const autoLayout = (layoutMode: CytoscapeLayoutMode): cytoscape.LayoutOptions => ({
  name: 'cose',
  animate: false,
  randomize: false,
  fit: true,
  padding: 32,
  ...(layoutMode === 'faction'
    ? {
        // CoSE is compound-aware; fixed forces keep faction clusters repeatable.
        nestingFactor: 1.2,
        nodeRepulsion: 8000,
        idealEdgeLength: 110
      }
    : {
        nodeRepulsion: 6500,
        idealEdgeLength: 96
      })
})

const layoutFor = (graph: ProjectedGraph, layoutMode: CytoscapeLayoutMode) => (
  hasCompleteSavedPositions(graph, layoutMode) ? presetLayout : autoLayout(layoutMode)
)

const stableHash = (value: string) => {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0) ?? 0
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

const centroid = (positions: readonly cytoscape.Position[]): cytoscape.Position => {
  if (positions.length === 0) return { x: 0, y: 0 }

  const sum = positions.reduce(
    (position, item) => ({ x: position.x + item.x, y: position.y + item.y }),
    { x: 0, y: 0 }
  )
  return { x: sum.x / positions.length, y: sum.y / positions.length }
}

const seedNear = (id: string, origin: cytoscape.Position): cytoscape.Position => {
  const hash = stableHash(id)
  const angle = (hash % 360) * Math.PI / 180
  const radius = 88 + (hash % 24)
  return {
    x: origin.x + Math.cos(angle) * radius,
    y: origin.y + Math.sin(angle) * radius
  }
}

const currentCharacterPositions = (core: cytoscape.Core) => {
  const positions = new Map<string, cytoscape.Position>()
  core.elements().forEach((element) => {
    const kind: unknown = element.data('kind')
    const id: unknown = element.data('id')
    if (kind === 'character' && typeof id === 'string') {
      positions.set(id, { ...element.position() })
    }
  })
  return positions
}

const positionElements = (
  elements: cytoscape.ElementDefinition[],
  previousPositions: ReadonlyMap<string, cytoscape.Position>
): cytoscape.ElementDefinition[] => {
  const fallbackOrigin = centroid([...previousPositions.values()])

  return elements.map((element) => {
    const kind: unknown = element.data.kind
    const id: unknown = element.data.id
    if (kind !== 'character' || typeof id !== 'string' || element.position) return element

    const previousPosition = previousPositions.get(id)
    if (previousPosition) return { ...element, position: { ...previousPosition } }

    const connectedSurvivorPositions = elements.flatMap((candidate) => {
      const candidateKind: unknown = candidate.data.kind
      const source: unknown = candidate.data.source
      const target: unknown = candidate.data.target
      if (candidateKind !== 'relationship'
        || typeof source !== 'string'
        || typeof target !== 'string') return []

      const connectedId = source === id ? target : target === id ? source : undefined
      const connectedPosition = connectedId ? previousPositions.get(connectedId) : undefined
      return connectedPosition ? [connectedPosition] : []
    })
    const origin = connectedSurvivorPositions.length > 0
      ? centroid(connectedSurvivorPositions)
      : fallbackOrigin

    return { ...element, position: seedNear(id, origin) }
  })
}

const collectionForStableKey = (core: cytoscape.Core, stableKey: string) => {
  const character = core.getElementById(`character:${stableKey}`)
  if (character.length > 0) return character
  return core.getElementById(`relationship:${stableKey}`)
}

const syncRenderDiagnostics = (core: cytoscape.Core) => {
  nodeCount.value = core.nodes('.character').length
  edgeCount.value = core.edges('.relationship').length
}

const syncSelection = (stableKey = props.selectedKey) => {
  const core = graphCore
  if (!core) return

  syncingSelection = true
  try {
    core.elements().removeClass('is-selected').unselect()
    if (!stableKey) return

    const selected = collectionForStableKey(core, stableKey)
    if (selected.length > 0) selected.addClass('is-selected').select()
  } finally {
    syncingSelection = false
  }
}

const handleInteraction: cytoscape.EventHandler = (event) => {
  if (syncingSelection) return

  const target: unknown = event.target
  if (!isInteractionTarget(target)) return

  const kind: unknown = target.data('kind')
  const stableKey: unknown = kind === 'character'
    ? target.data('characterKey')
    : kind === 'relationship'
      ? target.data('relationshipKey')
      : undefined

  if (typeof stableKey !== 'string') return

  const interaction = `${kind}:${stableKey}`
  if (lastInteraction === interaction) return
  lastInteraction = interaction
  queueMicrotask(() => {
    if (lastInteraction === interaction) lastInteraction = undefined
  })

  syncSelection(stableKey)
  if (kind === 'character') emit('select-character', stableKey)
  if (kind === 'relationship') emit('select-relationship', stableKey)
}

const replaceElements = () => {
  const core = graphCore
  if (!core) return

  const previousPositions = currentCharacterPositions(core)
  const elements = positionElements(
    toCytoscapeElements(props.graph, { layoutMode: props.layoutMode }),
    previousPositions
  )
  core.batch(() => {
    core.remove(core.elements())
    core.add(elements)
  })
  syncRenderDiagnostics(core)
  syncSelection()
}

const relayout = () => {
  graphCore?.layout(autoLayout(props.layoutMode)).run()
}

defineExpose({ relayout })

const initializeGraph = async () => {
  const container = graphContainer.value
  if (!container || disposed || graphCore || isLoading.value) return

  isLoading.value = true
  loadFailed.value = false
  let initializedCore: cytoscape.Core | undefined
  let interactionsBound = false

  try {
    const { default: cytoscape } = await loadCytoscape()
    if (disposed || graphCore) return

    initializedCore = cytoscape({
      container,
      elements: toCytoscapeElements(props.graph, { layoutMode: props.layoutMode }),
      style: cytoscapeStyles,
      layout: layoutFor(props.graph, props.layoutMode)
    })
    initializedCore.on(interactionEvents, interactionSelector, handleInteraction)
    interactionsBound = true
    graphCore = initializedCore
    syncRenderDiagnostics(initializedCore)
    syncSelection()
  } catch (error) {
    if (graphCore === initializedCore) graphCore = undefined
    if (initializedCore) {
      try {
        if (interactionsBound) {
          initializedCore.off(interactionEvents, interactionSelector, handleInteraction)
        }
        initializedCore.destroy()
      } catch (cleanupError) {
        if (!disposed) console.error('Failed to clean up Cytoscape initialization', cleanupError)
      }
    }

    if (disposed) return
    loadFailed.value = true
    console.error('Failed to initialize Cytoscape', error)
  } finally {
    isLoading.value = false
  }
}

onMounted(async () => {
  // Nuxt's .client wrapper swaps its hydration placeholder after mounted.
  await nextTick()
  void initializeGraph()
})

watch(
  () => [props.graph, props.layoutMode] as const,
  ([, layoutMode], [, previousLayoutMode]) => {
    if (!graphCore) return

    replaceElements()
    if (layoutMode !== previousLayoutMode) {
      graphCore.layout(layoutFor(props.graph, layoutMode)).run()
    }
  },
  { flush: 'post' }
)

watch(
  () => props.selectedKey,
  selectedKey => syncSelection(selectedKey),
  { flush: 'post' }
)

onBeforeUnmount(() => {
  disposed = true
  const core = graphCore
  if (!core) return

  core.off(interactionEvents, interactionSelector, handleInteraction)
  core.destroy()
  graphCore = undefined
  nodeCount.value = 0
  edgeCount.value = 0
})
</script>

<template>
  <div class="relationship-graph-shell">
    <div
      ref="graphContainer"
      data-relationship-graph
      class="relationship-graph"
      role="region"
      tabindex="0"
      aria-label="人物关系图。选择人物或关系以查看详情。"
      :aria-busy="isLoading || undefined"
      :data-node-count="nodeCount"
      :data-edge-count="edgeCount"
    />
    <div
      v-if="loadFailed"
      class="relationship-graph-error"
      role="alert"
    >
      <p>人物关系图加载失败。</p>
      <button
        type="button"
        class="relationship-graph-error__retry"
        @click="initializeGraph"
      >
        重试
      </button>
    </div>
  </div>
</template>

<style scoped>
.relationship-graph-shell {
  position: relative;
  inline-size: 100%;
  block-size: 100%;
}

.relationship-graph {
  min-block-size: 30rem;
  inline-size: 100%;
  overflow: hidden;
  border: 1px solid #cbd5e1;
  border-radius: 0.75rem;
  background-color: #f7f9fc;
  background-image:
    linear-gradient(rgb(203 213 225 / 24%) 1px, transparent 1px),
    linear-gradient(90deg, rgb(203 213 225 / 24%) 1px, transparent 1px);
  background-size: 24px 24px;
  color: #172033;
  outline: 3px solid transparent;
  outline-offset: 3px;
}

.relationship-graph-error {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 0.75rem;
  background: rgb(247 249 252 / 96%);
  color: #172033;
  text-align: center;
}

.relationship-graph-error p {
  margin: 0;
  font-weight: 600;
}

.relationship-graph-error__retry {
  min-block-size: 2.5rem;
  padding: 0.5rem 1rem;
  border: 1px solid #2563eb;
  border-radius: 0.375rem;
  background: #2563eb;
  color: #fff;
  cursor: pointer;
  font: inherit;
  font-weight: 600;
}

.relationship-graph-error__retry:focus-visible {
  outline: 3px solid rgb(37 99 235 / 28%);
  outline-offset: 3px;
}

.relationship-graph:focus-visible {
  border-color: #2563eb;
  outline-color: rgb(37 99 235 / 28%);
}

@media (max-width: 640px) {
  .relationship-graph {
    min-block-size: 24rem;
    border-radius: 0.5rem;
  }
}

</style>
