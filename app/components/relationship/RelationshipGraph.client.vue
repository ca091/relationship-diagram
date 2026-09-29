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
  'focus-character': [key: string]
  'focus-relationship': [key: string]
  'select-character': [key: string]
  'select-relationship': [key: string]
}>()

const graphContainer = ref<HTMLElement>()
const isLoading = ref(false)
const loadFailed = ref(false)
const nodeCount = ref(0)
const edgeCount = ref(0)
const layoutRunCount = ref(0)
let graphCore: cytoscape.Core | undefined
let resizeObserver: ResizeObserver | undefined
let disposed = false
let syncingSelection = false
let lastInteraction: string | undefined

const interactionSelector = 'node.character, edge.relationship'
const focusInteractionEvents = 'tap select'
const detailInteractionEvents = 'dbltap'

interface InteractionTarget {
  data: (key: string) => unknown
}

const isInteractionTarget = (value: unknown): value is InteractionTarget => (
  typeof value === 'object'
  && value !== null
  && 'data' in value
  && typeof value.data === 'function'
)

interface GraphInteraction {
  kind: 'character' | 'relationship'
  stableKey: string
}

const graphInteraction = (value: unknown): GraphInteraction | undefined => {
  if (!isInteractionTarget(value)) return undefined

  const kind = value.data('kind')
  const stableKey = kind === 'character'
    ? value.data('characterKey')
    : kind === 'relationship'
      ? value.data('relationshipKey')
      : undefined

  return (kind === 'character' || kind === 'relationship') && typeof stableKey === 'string'
    ? { kind, stableKey }
    : undefined
}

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

const isDenseGraph = (graph: ProjectedGraph) => (
  graph.relationships.length >= 50
  && graph.relationships.length >= graph.characters.length * 2
)

const presetLayout: cytoscape.LayoutOptions = {
  name: 'preset',
  fit: true,
  padding: 32
}

const autoLayout = (layoutMode: CytoscapeLayoutMode): cytoscape.LayoutOptions => {
  const options = {
    name: 'fcose',
    quality: 'default',
    animate: false,
    randomize: true,
    fit: true,
    padding: 64,
    numIter: 2500,
    tile: true,
    ...(layoutMode === 'faction'
      ? {
          nodeSeparation: 100,
          nestingFactor: 0.8,
          nodeRepulsion: () => 11000,
          idealEdgeLength: (edge: cytoscape.EdgeSingular) => (
            edge.data('strength') === 3 ? 120 : 170
          )
        }
      : {
          nodeSeparation: 80,
          nodeRepulsion: () => 8500,
          idealEdgeLength: (edge: cytoscape.EdgeSingular) => (
            edge.data('strength') === 3 ? 105 : 145
          )
        })
  }

  // Cytoscape core types cannot know options supplied by registered layout extensions.
  return options as cytoscape.LayoutOptions
}

const layoutFor = (graph: ProjectedGraph, layoutMode: CytoscapeLayoutMode) => (
  hasCompleteSavedPositions(graph, layoutMode) && !isDenseGraph(graph)
    ? presetLayout
    : autoLayout(layoutMode)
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
    core.elements().removeClass('is-selected is-contextual is-muted').unselect()
    if (!stableKey) return

    const selectedCharacter = core.getElementById(`character:${stableKey}`)
    const selectedRelationship = core.getElementById(`relationship:${stableKey}`)
    const selected = selectedCharacter.length > 0 ? selectedCharacter : selectedRelationship
    if (selected.length === 0) return

    core.nodes('.character').addClass('is-muted')
    core.edges('.relationship').addClass('is-muted')
    selected.removeClass('is-muted').addClass('is-selected').select()

    if (selectedCharacter.length > 0) {
      const characterId = `character:${stableKey}`
      core.edges('.relationship').forEach((edge) => {
        const source = edge.data('source')
        const target = edge.data('target')
        if (source !== characterId && target !== characterId) return

        edge.removeClass('is-muted').addClass('is-contextual')
        const neighbourId = source === characterId ? target : source
        if (typeof neighbourId === 'string') {
          core.getElementById(neighbourId).removeClass('is-muted').addClass('is-contextual')
        }
      })
    } else {
      const relationship = props.graph.relationships.find(candidate => candidate.key === stableKey)
      if (relationship) {
        core.getElementById(`character:${relationship.sourceKey}`).removeClass('is-muted').addClass('is-contextual')
        core.getElementById(`character:${relationship.targetKey}`).removeClass('is-muted').addClass('is-contextual')
      }
    }
  } finally {
    syncingSelection = false
  }
}

const handleInteraction: cytoscape.EventHandler = (event) => {
  if (syncingSelection) return

  const interactionTarget = graphInteraction(event.target)
  if (!interactionTarget) return
  const { kind, stableKey } = interactionTarget

  const interaction = `${kind}:${stableKey}`
  if (lastInteraction === interaction) return
  lastInteraction = interaction
  queueMicrotask(() => {
    if (lastInteraction === interaction) lastInteraction = undefined
  })

  syncSelection(props.selectedKey === stableKey ? undefined : stableKey)
  if (kind === 'character') emit('focus-character', stableKey)
  if (kind === 'relationship') emit('focus-relationship', stableKey)
}

const handleDetailInteraction: cytoscape.EventHandler = (event) => {
  if (syncingSelection) return

  const interactionTarget = graphInteraction(event.target)
  if (!interactionTarget) return
  const { kind, stableKey } = interactionTarget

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
  const core = graphCore
  if (!core) return

  layoutRunCount.value += 1
  core.layout(autoLayout(props.layoutMode)).run()
}

const fit = () => {
  const core = graphCore
  if (!core) return

  core.resize()
  core.fit(core.elements(), 48)
}

const centerOn = (stableKey: string) => {
  const core = graphCore
  if (!core) return false

  const selected = collectionForStableKey(core, stableKey)
  if (selected.length === 0) return false

  core.center(selected)
  return true
}

const zoomBy = (factor: number) => {
  const core = graphCore
  if (!core || !Number.isFinite(factor) || factor <= 0) return
  core.zoom({
    level: Math.max(core.minZoom(), Math.min(core.maxZoom(), core.zoom() * factor)),
    renderedPosition: { x: core.width() / 2, y: core.height() / 2 }
  })
}

export interface RelationshipGraphHandle {
  fit: () => void
  relayout: () => void
  centerOn: (stableKey: string) => boolean
  zoomBy: (factor: number) => void
}

defineExpose<RelationshipGraphHandle>({ fit, relayout, centerOn, zoomBy })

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
    initializedCore.on(focusInteractionEvents, interactionSelector, handleInteraction)
    initializedCore.on(detailInteractionEvents, interactionSelector, handleDetailInteraction)
    interactionsBound = true
    graphCore = initializedCore
    syncRenderDiagnostics(initializedCore)
    syncSelection()
  } catch (error) {
    if (graphCore === initializedCore) graphCore = undefined
    if (initializedCore) {
      try {
        if (interactionsBound) {
          initializedCore.off(focusInteractionEvents, interactionSelector, handleInteraction)
          initializedCore.off(detailInteractionEvents, interactionSelector, handleDetailInteraction)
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
  if (graphContainer.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => graphCore?.resize())
    resizeObserver.observe(graphContainer.value)
  }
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
  resizeObserver?.disconnect()
  resizeObserver = undefined
  const core = graphCore
  if (!core) return

  core.off(focusInteractionEvents, interactionSelector, handleInteraction)
  core.off(detailInteractionEvents, interactionSelector, handleDetailInteraction)
  core.destroy()
  graphCore = undefined
  nodeCount.value = 0
  edgeCount.value = 0
})
</script>

<template>
  <div class="relationship-graph-shell relative size-full">
    <div
      ref="graphContainer"
      data-relationship-graph
      class="relationship-graph size-full min-h-96 overflow-hidden bg-mist-100 bg-[linear-gradient(rgb(158_174_162_/_0.22)_1px,transparent_1px),linear-gradient(90deg,rgb(158_174_162_/_0.22)_1px,transparent_1px)] bg-[size:24px_24px] text-mist-900 outline-none ring-celadon-500/30 focus-visible:ring-3"
      role="region"
      tabindex="0"
      aria-label="人物关系图。选择人物或关系以查看详情。"
      :aria-busy="isLoading || undefined"
      :data-node-count="nodeCount"
      :data-edge-count="edgeCount"
      :data-layout-run-count="layoutRunCount"
      :data-selected-key="selectedKey"
    />
    <div
      v-if="loadFailed"
      class="relationship-graph-error absolute inset-0 grid place-content-center justify-items-center gap-3 bg-mist-50/95 text-center text-mist-900"
      role="alert"
    >
      <p class="font-semibold">人物关系图加载失败。</p>
      <UButton
        type="button"
        color="primary"
        variant="solid"
        @click="initializeGraph"
      >
        重试
      </UButton>
    </div>
  </div>
</template>
