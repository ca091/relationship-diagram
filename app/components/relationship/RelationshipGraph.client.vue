<script setup lang="ts">
import cytoscape from 'cytoscape'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

import {
  toCytoscapeElements,
  type CytoscapeLayoutMode
} from '../../features/graph/cytoscape-elements'
import { cytoscapeStyles } from '../../features/graph/cytoscape-styles'
import type { ProjectedGraph } from '../../features/graph/graph.schema'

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
let graphCore: cytoscape.Core | undefined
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
  graph.layout
  && graph.layout.mode === layoutMode
  && graph.characters.every(character => Object.hasOwn(graph.layout?.positions ?? {}, character.key))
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

const collectionForStableKey = (core: cytoscape.Core, stableKey: string) => {
  const character = core.getElementById(`character:${stableKey}`)
  if (character.length > 0) return character
  return core.getElementById(`relationship:${stableKey}`)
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

  const elements = toCytoscapeElements(props.graph, { layoutMode: props.layoutMode })
  core.batch(() => {
    core.remove(core.elements())
    core.add(elements)
  })
  syncSelection()
}

const relayout = () => {
  graphCore?.layout(autoLayout(props.layoutMode)).run()
}

defineExpose({ relayout })

onMounted(() => {
  const container = graphContainer.value
  if (!container || graphCore) return

  graphCore = cytoscape({
    container,
    elements: toCytoscapeElements(props.graph, { layoutMode: props.layoutMode }),
    style: cytoscapeStyles,
    layout: layoutFor(props.graph, props.layoutMode)
  })
  graphCore.on(interactionEvents, interactionSelector, handleInteraction)
  syncSelection()
})

watch(
  () => [props.graph, props.layoutMode] as const,
  ([, layoutMode], [, previousLayoutMode]) => {
    if (!graphCore) return

    replaceElements()
    if (layoutMode !== previousLayoutMode && !hasCompleteSavedPositions(props.graph, layoutMode)) {
      relayout()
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
  const core = graphCore
  if (!core) return

  core.off(interactionEvents, interactionSelector, handleInteraction)
  core.destroy()
  graphCore = undefined
})
</script>

<template>
  <div
    ref="graphContainer"
    data-relationship-graph
    class="relationship-graph"
    role="region"
    tabindex="0"
    aria-label="人物关系图。选择人物或关系以查看详情。"
  />
</template>

<style scoped>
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
