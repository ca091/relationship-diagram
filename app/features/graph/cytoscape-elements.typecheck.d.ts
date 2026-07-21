import type { WorkGraphDTO } from './graph.schema'
import type { CytoscapeLayoutMode, toCytoscapeElements } from './cytoscape-elements'

type Equal<Left, Right> = (
  <Value>() => Value extends Left ? 1 : 2
) extends (
  <Value>() => Value extends Right ? 1 : 2
)
  ? true
  : false

type Assert<Value extends true> = Value
type AdapterInput = Parameters<typeof toCytoscapeElements>[0]
type AdapterOptions = Parameters<typeof toCytoscapeElements>[1]
type _rawGraphCannotBeAdapted = Assert<Equal<WorkGraphDTO extends AdapterInput ? true : false, false>>
type _adapterAcceptsBothLayoutModes = Assert<Equal<AdapterOptions['layoutMode'], CytoscapeLayoutMode>>
