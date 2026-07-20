import type { WorkGraphDTO } from './graph.schema'
import { toCytoscapeElements } from './cytoscape-elements'

declare const rawGraph: WorkGraphDTO

// @ts-expect-error The Cytoscape adapter only accepts a branded ProjectedGraph.
toCytoscapeElements(rawGraph, { layoutMode: 'faction' })
