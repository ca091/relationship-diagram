import type { GraphViewState, Layouts, ProjectedGraph, WorkGraphDTO } from './graph.schema'
import { workGraphSchema } from './graph.schema'

type Equal<Left, Right> = (
  <Value>() => Value extends Left ? 1 : 2
) extends (
  <Value>() => Value extends Right ? 1 : 2
)
  ? true
  : false

type Assert<Value extends true> = Value
type IsReadonly<Object, Key extends keyof Object> = Equal<
  { [Property in Key]: Object[Property] },
  { -readonly [Property in Key]: Object[Property] }
> extends true
  ? false
  : true

type ParsedGraph = ReturnType<typeof workGraphSchema.parse>
type _schemaOutputIsWorkGraphDTO = Assert<Equal<ParsedGraph, WorkGraphDTO>>
type _rawGraphCannotBeProjected = Assert<Equal<WorkGraphDTO extends ProjectedGraph ? true : false, false>>
type _characterArraysAreReadonly = Assert<Equal<'push' extends keyof WorkGraphDTO['characters'] ? true : false, false>>
type _characterPropertiesAreReadonly = Assert<IsReadonly<WorkGraphDTO['characters'][number], 'name'>>
type _layoutsMatchExportedType = Assert<Equal<WorkGraphDTO['layouts'], Layouts>>
type _layoutsPropertyIsReadonly = Assert<IsReadonly<WorkGraphDTO, 'layouts'>>
type _factionPositionsAreReadonly = Assert<IsReadonly<NonNullable<Layouts['faction']>, 'positions'>>
type _viewStateFiltersAreReadonly = Assert<Equal<
  'push' extends keyof NonNullable<GraphViewState['factionKeys']> ? true : false,
  false
>>
