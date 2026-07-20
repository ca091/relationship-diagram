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
  totalUnits: MaybeRefOrGetter<number | undefined>,
  options: GraphViewStateOptions = {}
) {
  const route = options.route ?? useRoute()
  const router = options.router ?? useRouter()
  const routeUnit = positiveInteger(firstQueryValue(route.query.unit))
  const routeFocus = firstQueryValue(route.query.focus)
  const routeLayout = firstQueryValue(route.query.layout)
  const readyTotal = () => {
    const value = toValue(totalUnits)
    return typeof value === 'number' && Number.isFinite(value) && value > 0
      ? Math.trunc(value)
      : undefined
  }
  const clampWhenReady = (unit: number) => {
    const total = readyTotal()
    return total === undefined ? unit : boundedUnit(unit, total)
  }

  const state = reactive<PublicGraphState>({
    mode: 'progress',
    unit: clampWhenReady(routeUnit ?? 1),
    ...(validKey(routeFocus) ? { focusCharacterKey: routeFocus.trim() } : {}),
    layoutMode: routeLayout === 'free' ? 'free' : 'faction',
    relationshipTypes: [],
    factionKeys: []
  })
  const fullModeConfirmationPending = ref(false)
  const mounted = ref(false)
  // Saved progress and route progress are separate: query values never mutate storage.
  let preferredProgressUnit = 1
  let querySyncGeneration = 0

  const activeStorage = () => {
    if (options.storage !== undefined) return options.storage
    if (!import.meta.client) return null
    try {
      return window.localStorage
    } catch {
      return null
    }
  }

  const storageKey = computed(() => `${storagePrefix}${toValue(workKey)}`)

  const readStoredUnit = () => {
    try {
      const stored = parseStoredState(activeStorage()?.getItem(storageKey.value) ?? null)
      return positiveInteger(stored.unit)
    } catch {
      return undefined
    }
  }

  const persistProgressUnit = () => {
    if (!mounted.value || state.mode !== 'progress') return
    try {
      activeStorage()?.setItem(storageKey.value, JSON.stringify({ unit: state.unit }))
    } catch {
      // Progress persistence is best-effort; state and URL remain authoritative.
    }
  }

  const syncQuery = async (generation: number) => {
    if (!mounted.value || readyTotal() === undefined || generation !== querySyncGeneration) return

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

  const scheduleQuerySync = () => {
    const generation = ++querySyncGeneration
    if (readyTotal() === undefined) return
    queueMicrotask(() => {
      if (generation === querySyncGeneration) void syncQuery(generation)
    })
  }

  const applyRouteQuery = () => {
    const unit = positiveInteger(firstQueryValue(route.query.unit))
    const focus = firstQueryValue(route.query.focus)
    const layout = firstQueryValue(route.query.layout)

    if (unit !== undefined) {
      state.unit = clampWhenReady(unit)
    } else {
      state.unit = clampWhenReady(preferredProgressUnit)
    }
    state.focusCharacterKey = validKey(focus) ? focus.trim() : undefined
    state.layoutMode = layout === 'free' ? 'free' : 'faction'
    // Normalization must run even if invalid input resolves to the existing state.
    scheduleQuerySync()
  }

  const resetForWork = (loadStorage: boolean) => {
    // Invalidate canonicalization queued for the previous work before its key changes.
    querySyncGeneration++
    const routeUnitValue = positiveInteger(firstQueryValue(route.query.unit))
    const routeFocusValue = firstQueryValue(route.query.focus)
    const routeLayoutValue = firstQueryValue(route.query.layout)
    const storedUnit = loadStorage ? readStoredUnit() : undefined

    preferredProgressUnit = storedUnit ?? 1
    state.mode = 'progress'
    state.unit = clampWhenReady(routeUnitValue ?? preferredProgressUnit)
    state.focusCharacterKey = validKey(routeFocusValue) ? routeFocusValue.trim() : undefined
    state.layoutMode = routeLayoutValue === 'free' ? 'free' : 'faction'
    state.relationshipTypes = []
    state.factionKeys = []
    fullModeConfirmationPending.value = false

    scheduleQuerySync()
  }

  onMounted(() => {
    mounted.value = true
    resetForWork(true)
  })

  watch(() => toValue(totalUnits), () => {
    const unit = positiveInteger(firstQueryValue(route.query.unit)) ?? preferredProgressUnit
    state.unit = clampWhenReady(unit)
    scheduleQuerySync()
  })

  watch(
    () => toValue(workKey),
    () => resetForWork(mounted.value),
    { flush: 'sync' }
  )

  watch(
    () => [route.query.unit, route.query.focus, route.query.layout] as const,
    applyRouteQuery,
    { flush: 'sync' }
  )

  const setUnit = (unit: number) => {
    if (!Number.isFinite(unit)) return
    preferredProgressUnit = clampWhenReady(Math.max(Math.trunc(unit), 1))
    state.unit = preferredProgressUnit
    persistProgressUnit()
    scheduleQuerySync()
  }

  const setFocusCharacter = (key?: string) => {
    state.focusCharacterKey = validKey(key) ? key.trim() : undefined
    scheduleQuerySync()
  }

  const clearFocus = () => setFocusCharacter()

  const setLayoutMode = (mode: PublicGraphState['layoutMode']) => {
    if (mode === 'faction' || mode === 'free') {
      state.layoutMode = mode
      scheduleQuerySync()
    }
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
    state.unit = clampWhenReady(preferredProgressUnit)
    preferredProgressUnit = state.unit
    persistProgressUnit()
    scheduleQuerySync()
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
