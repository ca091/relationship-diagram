import { computed, onMounted, reactive, readonly, ref, toValue, watch } from 'vue'
import type { MaybeRefOrGetter } from 'vue'

import {
  relationshipTypeSchema,
  type RelationshipType
} from '../features/graph/graph.schema'

export interface PublicGraphState {
  mode: 'progress' | 'full'
  unit: number
  focusCharacterKey?: string
  layoutMode: 'faction' | 'free'
  relationshipTypes: RelationshipType[]
  factionKeys: string[]
}

type QueryValue = string | (string | null)[] | null | undefined

interface RouteLike {
  query: Record<string, QueryValue>
}

interface RouterLike {
  replace: (location: { query: Record<string, QueryValue> }) => unknown
}

interface StorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export interface GraphViewStateOptions {
  route?: RouteLike
  router?: RouterLike
  storage?: StorageLike | null
}

interface PersistedGraphViewState {
  unit?: unknown
  focusCharacterKey?: unknown
  layoutMode?: unknown
  relationshipTypes?: unknown
  factionKeys?: unknown
}

const storagePrefix = 'relationship-diagram:view:'

const firstQueryValue = (value: QueryValue) => Array.isArray(value) ? value[0] : value

const positiveInteger = (value: unknown) => {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return undefined
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
}

const boundedUnit = (unit: number, totalUnits: number) => (
  Math.min(Math.max(Math.trunc(unit), 1), Math.max(Math.trunc(totalUnits), 1))
)

const validKey = (value: unknown): value is string => (
  typeof value === 'string' && value.trim().length > 0
)

const uniqueKeys = (values: readonly unknown[]) => (
  [...new Set(values.filter(validKey).map(value => value.trim()))]
)

const uniqueRelationshipTypes = (values: readonly unknown[]) => {
  const valid = values.flatMap((value) => {
    const parsed = relationshipTypeSchema.safeParse(value)
    return parsed.success ? [parsed.data] : []
  })
  return [...new Set(valid)]
}

const parseStoredState = (value: string | null): PersistedGraphViewState => {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    return typeof parsed === 'object' && parsed !== null
      ? parsed as PersistedGraphViewState
      : {}
  } catch {
    return {}
  }
}

export function useGraphViewState(
  workKey: MaybeRefOrGetter<string>,
  totalUnits: MaybeRefOrGetter<number>,
  options: GraphViewStateOptions = {}
) {
  const route = options.route ?? useRoute()
  const router = options.router ?? useRouter()
  const routeUnit = positiveInteger(firstQueryValue(route.query.unit))
  const routeFocus = firstQueryValue(route.query.focus)
  const routeLayout = firstQueryValue(route.query.layout)
  const initialTotal = Math.max(Math.trunc(toValue(totalUnits)), 1)

  const state = reactive<PublicGraphState>({
    mode: 'progress',
    unit: boundedUnit(routeUnit ?? 1, initialTotal),
    ...(validKey(routeFocus) ? { focusCharacterKey: routeFocus.trim() } : {}),
    layoutMode: routeLayout === 'free' ? 'free' : 'faction',
    relationshipTypes: [],
    factionKeys: []
  })
  const fullModeConfirmationPending = ref(false)
  const mounted = ref(false)
  let syncingFromRoute = false

  const activeStorage = () => {
    if (options.storage !== undefined) return options.storage
    return import.meta.client ? window.localStorage : null
  }

  const storageKey = computed(() => `${storagePrefix}${toValue(workKey)}`)

  const persistProgressState = () => {
    if (!mounted.value) return
    activeStorage()?.setItem(storageKey.value, JSON.stringify({
      unit: state.unit,
      ...(state.focusCharacterKey ? { focusCharacterKey: state.focusCharacterKey } : {}),
      layoutMode: state.layoutMode,
      relationshipTypes: state.relationshipTypes,
      factionKeys: state.factionKeys
    }))
  }

  const syncQuery = async () => {
    if (!mounted.value || syncingFromRoute) return

    const nextQuery: Record<string, QueryValue> = {
      ...route.query,
      unit: String(state.unit),
      layout: state.layoutMode
    }
    if (state.focusCharacterKey) nextQuery.focus = state.focusCharacterKey
    else delete nextQuery.focus

    const currentUnit = firstQueryValue(route.query.unit)
    const currentFocus = firstQueryValue(route.query.focus)
    const currentLayout = firstQueryValue(route.query.layout)
    if (
      currentUnit === nextQuery.unit
      && currentFocus === nextQuery.focus
      && currentLayout === nextQuery.layout
    ) return

    await router.replace({ query: nextQuery })
  }

  const applyRouteQuery = () => {
    const unit = positiveInteger(firstQueryValue(route.query.unit))
    const focus = firstQueryValue(route.query.focus)
    const layout = firstQueryValue(route.query.layout)
    syncingFromRoute = true
    try {
      if (unit !== undefined) state.unit = boundedUnit(unit, toValue(totalUnits))
      state.focusCharacterKey = validKey(focus) ? focus.trim() : undefined
      if (layout === 'faction' || layout === 'free') state.layoutMode = layout
    } finally {
      syncingFromRoute = false
    }
  }

  onMounted(() => {
    const stored = parseStoredState(activeStorage()?.getItem(storageKey.value) ?? null)
    const queryHasUnit = routeUnit !== undefined
    const queryHasFocus = validKey(routeFocus)
    const queryHasLayout = routeLayout === 'faction' || routeLayout === 'free'

    if (!queryHasUnit) {
      const unit = positiveInteger(stored.unit)
      if (unit !== undefined) state.unit = boundedUnit(unit, toValue(totalUnits))
    }
    if (!queryHasFocus && validKey(stored.focusCharacterKey)) {
      state.focusCharacterKey = stored.focusCharacterKey.trim()
    }
    if (!queryHasLayout && (stored.layoutMode === 'faction' || stored.layoutMode === 'free')) {
      state.layoutMode = stored.layoutMode
    }
    if (Array.isArray(stored.relationshipTypes)) {
      state.relationshipTypes = uniqueRelationshipTypes(stored.relationshipTypes)
    }
    if (Array.isArray(stored.factionKeys)) {
      state.factionKeys = uniqueKeys(stored.factionKeys)
    }

    // Full mode and an open confirmation are deliberately never restored.
    state.mode = 'progress'
    fullModeConfirmationPending.value = false
    mounted.value = true
    persistProgressState()
    void syncQuery()
  })

  watch(() => toValue(totalUnits), (total) => {
    state.unit = boundedUnit(state.unit, total)
  })

  watch(
    () => [route.query.unit, route.query.focus, route.query.layout] as const,
    applyRouteQuery
  )

  watch(
    () => [
      state.unit,
      state.focusCharacterKey,
      state.layoutMode,
      ...state.relationshipTypes,
      '|',
      ...state.factionKeys
    ],
    () => {
      persistProgressState()
      void syncQuery()
    }
  )

  const setUnit = (unit: number) => {
    if (!Number.isFinite(unit)) return
    state.unit = boundedUnit(unit, toValue(totalUnits))
  }

  const setFocusCharacter = (key?: string) => {
    state.focusCharacterKey = validKey(key) ? key.trim() : undefined
  }

  const clearFocus = () => setFocusCharacter()

  const setLayoutMode = (mode: PublicGraphState['layoutMode']) => {
    if (mode === 'faction' || mode === 'free') state.layoutMode = mode
  }

  const setRelationshipTypes = (types: readonly unknown[]) => {
    state.relationshipTypes = uniqueRelationshipTypes(types)
  }

  const setFactionKeys = (keys: readonly unknown[]) => {
    state.factionKeys = uniqueKeys(keys)
  }

  const requestFullMode = () => {
    if (state.mode === 'progress') fullModeConfirmationPending.value = true
  }

  const cancelFullMode = () => {
    fullModeConfirmationPending.value = false
  }

  const confirmFullMode = () => {
    if (!fullModeConfirmationPending.value) return
    state.mode = 'full'
    fullModeConfirmationPending.value = false
  }

  const returnToProgress = () => {
    state.mode = 'progress'
    fullModeConfirmationPending.value = false
    state.unit = boundedUnit(state.unit, toValue(totalUnits))
  }

  return {
    state: readonly(state),
    fullModeConfirmationPending: readonly(fullModeConfirmationPending),
    setUnit,
    setFocusCharacter,
    clearFocus,
    setLayoutMode,
    setRelationshipTypes,
    setFactionKeys,
    requestFullMode,
    cancelFullMode,
    confirmFullMode,
    returnToProgress
  }
}
