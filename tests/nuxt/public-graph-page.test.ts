import { mockComponent, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, reactive, ref, type Component } from 'vue'
import { createError, getRequestURL } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import SpoilerControl from '../../app/components/relationship/SpoilerControl.vue'
import GraphToolbar from '../../app/components/relationship/GraphToolbar.vue'
import { useGraphViewState } from '../../app/composables/useGraphViewState'
import CataloguePage from '../../app/pages/index.vue'
import WorkPage from '../../app/pages/works/[slug].vue'
import { fictionalWork } from '../fixtures/fictional-work'

mockComponent('RelationshipGraph', {
  name: 'RelationshipGraph',
  props: ['graph', 'layoutMode', 'selectedKey'],
  setup(props) {
    return () => h('div', {
      'data-projected-graph': '',
      'data-character-count': props.graph.characters.length,
      'data-relationship-count': props.graph.relationships.length,
      'data-projection-mode': props.graph.projection.mode,
      'data-projection-unit': props.graph.projection.unit,
      'data-layout-mode': props.layoutMode,
      'data-work-slug': props.graph.work.slug,
      'data-selected-key': props.selectedKey ?? ''
    })
  }
})

const flush = async () => {
  await nextTick()
  await Promise.resolve()
  await nextTick()
}

const mountedPages: Array<{ unmount: () => void }> = []
const trackedMountSuspended = async (
  component: Component,
  options: NonNullable<Parameters<typeof mountSuspended>[1]>
) => {
  const wrapper = await mountSuspended(component, options)
  mountedPages.push(wrapper)
  return wrapper
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  for (const wrapper of mountedPages.splice(0)) wrapper.unmount()
})

const mountState = ({
  workKey = 'the-signal',
  totalUnits = 4,
  query = {},
  stored,
  storedByWork
}: {
  workKey?: string
  totalUnits?: number | undefined
  query?: Record<string, string | undefined>
  stored?: Record<string, unknown>
  storedByWork?: Record<string, Record<string, unknown>>
} = {}) => {
  const route = reactive({ query: { ...query } })
  const replace = vi.fn(async ({ query: nextQuery }: { query: Record<string, unknown> }) => {
    route.query = { ...nextQuery } as Record<string, string | undefined>
  })
  const values = new Map<string, string>()
  if (stored) values.set(`relationship-diagram:view:${workKey}`, JSON.stringify(stored))
  for (const [key, value] of Object.entries(storedByWork ?? {})) {
    values.set(`relationship-diagram:view:${key}`, JSON.stringify(value))
  }
  const storage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => values.set(key, value))
  }
  const total = ref<number | undefined>(totalUnits)
  const activeWorkKey = ref(workKey)
  let graphState!: ReturnType<typeof useGraphViewState>

  const wrapper = mount(defineComponent({
    setup() {
      graphState = useGraphViewState(activeWorkKey, total, { route, router: { replace }, storage })
      return () => null
    }
  }))

  return { wrapper, graphState, route, replace, storage, values, total, activeWorkKey }
}

describe('useGraphViewState', () => {
  it('starts spoiler-safe, clamps units and validates filter values', async () => {
    const { graphState, total } = mountState({ query: { unit: '99', layout: 'free' } })
    await flush()

    expect(graphState.state.mode).toBe('progress')
    expect(graphState.state.unit).toBe(4)
    expect(graphState.state.layoutMode).toBe('free')

    graphState.setUnit(-2)
    graphState.setRelationshipTypes(['friend', 'friend', 'not-a-type'])
    graphState.setFactionKeys(['wardens', '', 'wardens'])
    graphState.setFocusCharacter('')
    total.value = 2
    await flush()

    expect(graphState.state.unit).toBe(1)
    expect(graphState.state.relationshipTypes).toEqual(['friend'])
    expect(graphState.state.factionKeys).toEqual(['wardens'])
    expect(graphState.state.focusCharacterKey).toBeUndefined()
  })

  it('requires an explicit request and confirmation before full mode', async () => {
    const { graphState, storage } = mountState()
    await flush()

    storage.setItem.mockClear()
    graphState.setUnit(3)
    await flush()
    expect(JSON.parse(storage.setItem.mock.calls.at(-1)?.[1] ?? '{}')).toEqual({ unit: 3 })

    graphState.confirmFullMode()
    expect(graphState.state.mode).toBe('progress')

    graphState.requestFullMode()
    expect(graphState.fullModeConfirmationPending.value).toBe(true)
    graphState.cancelFullMode()
    expect(graphState.state.mode).toBe('progress')

    graphState.requestFullMode()
    graphState.confirmFullMode()
    expect(graphState.state.mode).toBe('full')

    storage.setItem.mockClear()
    graphState.setUnit(4)
    await flush()
    expect(storage.setItem).not.toHaveBeenCalled()

    graphState.returnToProgress()
    expect(graphState.state.mode).toBe('progress')
    expect(JSON.parse(storage.setItem.mock.calls.at(-1)?.[1] ?? '{}')).toEqual({ unit: 4 })
  })

  it('uses valid route state first, preserves unrelated query and restores safe per-work storage', async () => {
    const { graphState, route, replace, storage } = mountState({
      query: { unit: '3', focus: 'aria', layout: 'free', campaign: 'summer' },
      stored: {
        unit: 1,
        focusCharacterKey: 'borin',
        layoutMode: 'faction',
        relationshipTypes: ['enemy'],
        factionKeys: ['freefolk'],
        mode: 'full'
      }
    })
    await flush()

    expect(graphState.state).toMatchObject({
      mode: 'progress', unit: 3, focusCharacterKey: 'aria', layoutMode: 'free'
    })
    expect(storage.getItem).toHaveBeenCalledWith('relationship-diagram:view:the-signal')
    expect(graphState.state.relationshipTypes).toEqual([])
    expect(graphState.state.factionKeys).toEqual([])

    graphState.setUnit(2)
    graphState.clearFocus()
    graphState.setLayoutMode('faction')
    await flush()

    expect(route.query).toEqual({ unit: '2', layout: 'faction', campaign: 'summer' })
    expect(replace).toHaveBeenCalledTimes(1)
  })

  it('ignores invalid query values and remains SSR-safe without storage', async () => {
    const route = reactive({ query: { unit: 'wat', focus: '', layout: 'orbit', ref: 'reader' } })
    const replace = vi.fn()
    let graphState!: ReturnType<typeof useGraphViewState>
    const wrapper = mount(defineComponent({
      setup() {
        graphState = useGraphViewState('ssr-work', 6, {
          route,
          router: { replace },
          storage: null
        })
        return () => null
      }
    }))
    await flush()

    expect(graphState.state).toMatchObject({ mode: 'progress', unit: 1, layoutMode: 'faction' })
    expect(graphState.state.focusCharacterKey).toBeUndefined()
    expect(route.query.ref).toBe('reader')
    wrapper.unmount()
  })

  it('clears focus when external route navigation removes the focus query', async () => {
    const { graphState, route } = mountState({ query: { unit: '2', focus: 'aria', layout: 'faction' } })
    await flush()
    expect(graphState.state.focusCharacterKey).toBe('aria')

    route.query = { unit: '2', layout: 'faction', ref: 'next-link' }
    await flush()

    expect(graphState.state.focusCharacterKey).toBeUndefined()
    expect(route.query.ref).toBe('next-link')
  })

  it('loads isolated progress and resets transient state when the work key changes in place', async () => {
    const {
      graphState, activeWorkKey, route, storage
    } = mountState({
      workKey: 'work-a',
      totalUnits: 6,
      storedByWork: {
        'work-a': { unit: 3 },
        'work-b': { unit: 5 },
        'work-c': { unit: 4 }
      }
    })
    await flush()

    graphState.setFocusCharacter('aria')
    graphState.setLayoutMode('free')
    graphState.setRelationshipTypes(['enemy'])
    graphState.setFactionKeys(['wardens'])
    graphState.requestFullMode()
    storage.setItem.mockClear()

    route.query = { campaign: 'reader' }
    activeWorkKey.value = 'work-b'
    await flush()

    expect(graphState.state).toMatchObject({
      mode: 'progress',
      unit: 5,
      layoutMode: 'faction',
      relationshipTypes: [],
      factionKeys: []
    })
    expect(graphState.state.focusCharacterKey).toBeUndefined()
    expect(graphState.fullModeConfirmationPending.value).toBe(false)
    expect(storage.getItem).toHaveBeenCalledWith('relationship-diagram:view:work-b')
    expect(storage.setItem.mock.calls).not.toContainEqual([
      'relationship-diagram:view:work-b',
      JSON.stringify({ unit: 3 })
    ])
    expect(storage.setItem.mock.calls
      .filter(([key]) => key === 'relationship-diagram:view:work-b')
      .every(([, value]) => JSON.parse(value).unit === 5)).toBe(true)
    expect(route.query).toEqual({ campaign: 'reader', unit: '5', layout: 'faction' })

    route.query = { campaign: 'reader', unit: '2', focus: 'cato', layout: 'free' }
    activeWorkKey.value = 'work-c'
    await flush()

    expect(graphState.state).toMatchObject({
      mode: 'progress', unit: 2, focusCharacterKey: 'cato', layoutMode: 'free'
    })
    expect(graphState.state.relationshipTypes).toEqual([])
    expect(graphState.state.factionKeys).toEqual([])
  })

  it('resets and canonicalizes missing or invalid external unit and layout values', async () => {
    const { graphState, route, replace } = mountState({
      query: { unit: '3', focus: 'aria', layout: 'free', campaign: 'reader' },
      stored: { unit: 2 }
    })
    await flush()
    replace.mockClear()

    route.query = { unit: 'wat', layout: 'orbit', campaign: 'reader' }
    await flush()

    expect(graphState.state).toMatchObject({ mode: 'progress', unit: 2, layoutMode: 'faction' })
    expect(graphState.state.focusCharacterKey).toBeUndefined()
    expect(route.query).toEqual({ unit: '2', layout: 'faction', campaign: 'reader' })
    expect(replace).toHaveBeenCalledTimes(1)

    route.query = { campaign: 'next' }
    await flush()

    expect(graphState.state).toMatchObject({ unit: 2, layoutMode: 'faction' })
    expect(route.query).toEqual({ campaign: 'next', unit: '2', layout: 'faction' })
    expect(replace).toHaveBeenCalledTimes(2)
  })

  it('does not persist temporary route progress into either the current or next work', async () => {
    const { graphState, activeWorkKey, route, storage, values } = mountState({
      workKey: 'work-b',
      totalUnits: 8,
      storedByWork: {
        'work-b': { unit: 5 },
        'work-c': { unit: 4 }
      }
    })
    await flush()
    storage.setItem.mockClear()

    route.query = { unit: '2', layout: 'free', campaign: 'handoff' }
    await flush()
    expect(graphState.state.unit).toBe(2)
    expect(JSON.parse(values.get('relationship-diagram:view:work-b') ?? '{}')).toEqual({ unit: 5 })
    expect(storage.setItem).not.toHaveBeenCalled()

    activeWorkKey.value = 'work-c'
    await flush()
    expect(graphState.state.unit).toBe(2)
    expect(JSON.parse(values.get('relationship-diagram:view:work-b') ?? '{}')).toEqual({ unit: 5 })
    expect(JSON.parse(values.get('relationship-diagram:view:work-c') ?? '{}')).toEqual({ unit: 4 })
  })

  it('preserves a new work raw stored unit until that work total becomes ready', async () => {
    const { graphState, activeWorkKey, route, total, values } = mountState({
      workKey: 'work-a',
      totalUnits: 3,
      storedByWork: {
        'work-a': { unit: 2 },
        'work-b': { unit: 8 }
      }
    })
    await flush()

    total.value = undefined
    route.query = { campaign: 'reader' }
    activeWorkKey.value = 'work-b'
    await flush()

    expect(graphState.state.unit).toBe(8)
    expect(route.query).toEqual({ campaign: 'reader' })
    expect(JSON.parse(values.get('relationship-diagram:view:work-b') ?? '{}')).toEqual({ unit: 8 })

    total.value = 6
    await flush()

    expect(graphState.state.unit).toBe(6)
    expect(route.query).toEqual({ campaign: 'reader', unit: '6', layout: 'faction' })
    expect(JSON.parse(values.get('relationship-diagram:view:work-b') ?? '{}')).toEqual({ unit: 8 })
  })

  it('falls back safely when browser or injected storage cannot be read', async () => {
    type TestQuery = Record<string, string | (string | null)[] | null | undefined>
    const route = reactive({ query: {} as TestQuery })
    const replace = vi.fn(async ({ query }: { query: TestQuery }) => {
      route.query = { ...query }
    })
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('storage unavailable')
      }
    })

    let browserState!: ReturnType<typeof useGraphViewState>
    let browserWrapper: ReturnType<typeof mount> | undefined
    try {
      expect(() => {
        browserWrapper = mount(defineComponent({
          setup() {
            browserState = useGraphViewState('browser-storage', 4, { route, router: { replace } })
            return () => null
          }
        }))
      }).not.toThrow()
      await flush()
      expect(browserState.state.unit).toBe(1)
      expect(route.query).toEqual({ unit: '1', layout: 'faction' })
    } finally {
      browserWrapper?.unmount()
      if (originalDescriptor) Object.defineProperty(window, 'localStorage', originalDescriptor)
      else Reflect.deleteProperty(window, 'localStorage')
    }

    const throwingStorage = {
      getItem: vi.fn(() => { throw new Error('read denied') }),
      setItem: vi.fn()
    }
    let injectedState!: ReturnType<typeof useGraphViewState>
    let injectedWrapper: ReturnType<typeof mount> | undefined
    expect(() => {
      injectedWrapper = mount(defineComponent({
        setup() {
          injectedState = useGraphViewState('injected-storage', 5, {
            route: reactive({ query: {} }),
            router: { replace: vi.fn() },
            storage: throwingStorage
          })
          return () => null
        }
      }))
    }).not.toThrow()
    await flush()
    expect(injectedState.state.unit).toBe(1)
    injectedWrapper?.unmount()
  })

  it('keeps state and URL updates working when progress storage writes fail', async () => {
    type TestQuery = Record<string, string | (string | null)[] | null | undefined>
    const route = reactive({ query: {} as TestQuery })
    const replace = vi.fn(async ({ query }: { query: TestQuery }) => {
      route.query = { ...query }
    })
    const storage = {
      getItem: vi.fn(() => JSON.stringify({ unit: 2 })),
      setItem: vi.fn(() => { throw new Error('quota denied') })
    }
    let graphState!: ReturnType<typeof useGraphViewState>
    const wrapper = mount(defineComponent({
      setup() {
        graphState = useGraphViewState('write-failure', 5, { route, router: { replace }, storage })
        return () => null
      }
    }))
    await flush()

    expect(() => graphState.setUnit(3)).not.toThrow()
    await flush()
    expect(graphState.state.unit).toBe(3)
    expect(route.query).toEqual({ unit: '3', layout: 'faction' })

    graphState.requestFullMode()
    graphState.confirmFullMode()
    graphState.setUnit(4)
    expect(() => graphState.returnToProgress()).not.toThrow()
    await flush()
    expect(graphState.state).toMatchObject({ mode: 'progress', unit: 4 })
    expect(route.query).toEqual({ unit: '4', layout: 'faction' })
    wrapper.unmount()
  })
})

describe('GraphToolbar accessibility', () => {
  it('exposes search results as a labelled combobox and layout as pressed buttons', () => {
    const wrapper = mount(GraphToolbar, {
      props: {
        search: 'Aria',
        characters: [{ key: 'aria', name: 'Aria Venn', aliases: ['The Scout'] }],
        factions: [],
        factionKeys: [],
        relationshipTypes: [],
        layoutMode: 'faction',
        characterCount: 1,
        relationshipCount: 0
      },
      global: {
        stubs: {
          UInput: { template: '<input v-bind="$attrs">' },
          UButton: { template: '<button v-bind="$attrs"><slot /></button>' },
          UCheckbox: true
        }
      }
    })
    const input = wrapper.get('[role="combobox"]')
    const controls = input.attributes('aria-controls')

    expect(input.attributes()).toMatchObject({
      'aria-autocomplete': 'list',
      'aria-expanded': 'true'
    })
    expect(controls).toBeTruthy()
    expect(wrapper.get(`#${controls}`).attributes('role')).toBe('listbox')
    expect(wrapper.get('[role="option"]').text()).toContain('Aria Venn')
    expect(wrapper.get('[aria-live="polite"]').text()).toContain('找到 1')

    const layoutButtons = wrapper.findAll('.graph-toolbar__layout button')
    expect(layoutButtons.map(button => button.attributes('aria-pressed'))).toEqual(['true', 'false'])
  })

  it('supports arrow navigation, enter selection and escape dismissal', async () => {
    const wrapper = mount(GraphToolbar, {
      props: {
        search: 'a',
        characters: [
          { key: 'aria', name: 'Aria Venn', aliases: ['The Scout'] },
          { key: 'cato', name: 'Cato Rusk', aliases: ['The Voice'] }
        ],
        factions: [],
        factionKeys: [],
        relationshipTypes: [],
        layoutMode: 'faction',
        characterCount: 2,
        relationshipCount: 0
      },
      global: {
        stubs: {
          UInput: { template: '<input v-bind="$attrs">' },
          UButton: { template: '<button v-bind="$attrs"><slot /></button>' },
          UCheckbox: true
        }
      }
    })
    const input = wrapper.get('[role="combobox"]')

    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(input.attributes('aria-activedescendant')).toContain('option-0')
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(input.attributes('aria-activedescendant')).toContain('option-1')
    await input.trigger('keydown', { key: 'ArrowUp' })
    expect(input.attributes('aria-activedescendant')).toContain('option-0')
    await input.trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('select-character')?.at(-1)).toEqual(['aria'])

    await input.trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('update:search')?.at(-1)).toEqual([''])
    expect(input.attributes('aria-activedescendant')).toBeUndefined()
  })
})

describe('SpoilerControl', () => {
  it('uses a pending confirmation before emitting full-mode confirmation', async () => {
    const wrapper = mount(SpoilerControl, {
      props: {
        mode: 'progress', unit: 2, totalUnits: 4, unitType: 'episode', confirmationPending: false
      },
      global: {
        stubs: {
          UButton: { template: '<button><slot /></button>' },
          UInputNumber: true,
          USlider: true,
          UModal: { template: '<div v-if="open"><slot name="body"/><slot name="footer"/></div>', props: ['open'] }
        }
      }
    })

    await wrapper.get('[data-request-full]').trigger('click')
    expect(wrapper.emitted('request-full')).toHaveLength(1)
    expect(wrapper.emitted('confirm-full')).toBeUndefined()

    await wrapper.setProps({ confirmationPending: true })
    await wrapper.get('[data-confirm-full]').trigger('click')
    expect(wrapper.emitted('confirm-full')).toHaveLength(1)
  })

  it('puts the accessible name on the real focusable range and supports keyboard updates', async () => {
    const wrapper = mount(SpoilerControl, {
      props: {
        mode: 'progress', unit: 2, totalUnits: 4, unitType: 'episode', confirmationPending: false
      },
      global: {
        stubs: {
          UButton: { template: '<button><slot /></button>' },
          UInputNumber: true,
          UModal: true
        }
      }
    })
    const range = wrapper.get('input[type="range"]')

    expect(range.attributes('aria-label')).toBe('阅读进度')
    expect(range.attributes('aria-label')).not.toBe('Thumb')
    await range.setValue('3')
    expect(wrapper.emitted('update:unit')?.at(-1)).toEqual([3])
  })
})

describe('public work graph page', () => {
  const quietStubs = {
    SpoilerControl: defineComponent({
      name: 'SpoilerControl',
      props: ['mode', 'unit', 'confirmationPending'],
      emits: ['update:unit', 'request-full', 'confirm-full', 'cancel-full', 'return-progress'],
      template: '<div data-spoiler-control :data-mode="mode" :data-unit="unit" />'
    }),
    GraphToolbar: defineComponent({
      name: 'GraphToolbar',
      props: ['search', 'characterCount', 'relationshipCount', 'layoutMode'],
      emits: [
        'update:search', 'update:faction-keys', 'update:relationship-types',
        'update:layout-mode', 'select-character', 'clear-focus'
      ],
      template: '<div data-graph-toolbar :data-search="search" :data-character-count="characterCount" :data-relationship-count="relationshipCount" />'
    }),
    GraphDetailsDrawer: defineComponent({
      name: 'GraphDetailsDrawer',
      props: ['slug', 'unitType', 'selection', 'expectedRevisionId'],
      emits: ['close', 'revision-stale'],
      template: '<aside v-if="selection" data-detail-stub :data-detail-kind="selection.kind" :data-detail-key="selection.key" :data-expected-revision="expectedRevisionId" />'
    }),
    GraphListFallback: defineComponent({
      name: 'GraphListFallback',
      props: ['graph', 'selection'],
      emits: ['select'],
      template: '<div data-list-stub :data-count="graph.characters.length" />'
    })
  }

  it('validates the API payload, projects the route unit and passes only projected data to the graph', async () => {
    const unregister = registerEndpoint('/api/works/the-signal/graph', () => fictionalWork)
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        route: '/works/the-signal?unit=2&layout=free',
        global: { stubs: quietStubs }
      })
      const renderer = wrapper.get('[data-projected-graph]')

      expect(renderer.attributes()).toMatchObject({
        'data-character-count': '2',
        'data-relationship-count': '1',
        'data-projection-mode': 'progress',
        'data-projection-unit': '2',
        'data-layout-mode': 'free'
      })
      expect(wrapper.get('[data-spoiler-control]').attributes('data-unit')).toBe('2')
    } finally {
      unregister()
    }
  })

  it('rejects malformed successful payloads before rendering Cytoscape data', async () => {
    const unregister = registerEndpoint('/api/works/invalid-work/graph', () => ({
      schemaVersion: 1,
      work: { slug: 'invalid-work', title: 'Broken' }
    }))
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        route: '/works/invalid-work',
        global: { stubs: quietStubs }
      })

      expect(wrapper.text()).toContain('关系数据无法识别')
      expect(wrapper.find('[data-projected-graph]').exists()).toBe(false)
    } finally {
      unregister()
    }
  })

  it('rejects a valid graph payload that belongs to a different route slug', async () => {
    const unregister = registerEndpoint('/api/works/other-work/graph', () => fictionalWork)
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        route: '/works/other-work',
        global: { stubs: quietStubs }
      })

      expect(wrapper.text()).toContain('关系数据无法识别')
      expect(wrapper.find('[data-projected-graph]').exists()).toBe(false)
    } finally {
      unregister()
    }
  })

  it('responds to toolbar filters, layout and character focus through typed events', async () => {
    const unregister = registerEndpoint('/api/works/the-signal/graph', () => fictionalWork)
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        route: '/works/the-signal?unit=3',
        global: { stubs: quietStubs }
      })
      const toolbar = wrapper.findComponent(quietStubs.GraphToolbar)

      toolbar.vm.$emit('update:relationship-types', ['friend'])
      await flush()
      expect(wrapper.get('[data-projected-graph]').attributes('data-relationship-count')).toBe('1')

      toolbar.vm.$emit('update:relationship-types', [])
      toolbar.vm.$emit('update:layout-mode', 'free')
      toolbar.vm.$emit('select-character', 'cato')
      await flush()
      expect(wrapper.get('[data-projected-graph]').attributes()).toMatchObject({
        'data-character-count': '2',
        'data-relationship-count': '1',
        'data-layout-mode': 'free'
      })

      toolbar.vm.$emit('clear-focus')
      await flush()
      expect(wrapper.get('[data-projected-graph]').attributes('data-character-count')).toBe('3')
    } finally {
      unregister()
    }
  })

  it('clears a selected graph element when progress projection removes it', async () => {
    const unregister = registerEndpoint('/api/works/the-signal/graph', () => fictionalWork)
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        route: '/works/the-signal?unit=3',
        global: { stubs: quietStubs }
      })
      const toolbar = wrapper.findComponent(quietStubs.GraphToolbar)
      toolbar.vm.$emit('select-character', 'cato')
      await flush()
      expect(wrapper.get('[data-projected-graph]').attributes('data-selected-key')).toBe('cato')

      wrapper.findComponent(quietStubs.SpoilerControl).vm.$emit('update:unit', 2)
      await flush()

      expect(wrapper.get('[data-projected-graph]').attributes('data-selected-key')).toBe('')
    } finally {
      unregister()
    }
  })

  it('offers a visible semantic view and routes list relationship selection through the detail state', async () => {
    const unregister = registerEndpoint('/api/works/the-signal/graph', () => fictionalWork)
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        route: '/works/the-signal?unit=3',
        global: { stubs: quietStubs }
      })

      expect(wrapper.get('[data-view-graph]').attributes('aria-pressed')).toBe('true')
      await wrapper.get('[data-view-list]').trigger('click')
      expect(wrapper.get('[data-view-list]').attributes('aria-pressed')).toBe('true')
      expect(wrapper.find('[data-projected-graph]').exists()).toBe(false)

      wrapper.findComponent(quietStubs.GraphListFallback).vm.$emit('select', {
        kind: 'relationship', key: 'aria:enemy:cato'
      })
      await flush()
      expect(wrapper.get('[data-detail-stub]').attributes()).toMatchObject({
        'data-detail-kind': 'relationship',
        'data-detail-key': 'aria:enemy:cato',
        'data-expected-revision': 'revision-1'
      })

      wrapper.findComponent(quietStubs.SpoilerControl).vm.$emit('update:unit', 2)
      await flush()
      expect(wrapper.find('[data-detail-stub]').exists()).toBe(false)
    } finally {
      unregister()
    }
  })

  it('cache-busts and refreshes the graph when details report a newer published revision', async () => {
    const staleWork = {
      ...fictionalWork,
      work: {
        ...fictionalWork.work,
        id: 'work-stale-snapshot',
        slug: 'stale-snapshot'
      }
    }
    const nextWork = {
      ...staleWork,
      revision: { id: 'revision-2', version: 2 },
      characters: staleWork.characters.map(character => (
        character.key === 'aria'
          ? { ...character, summary: 'Revision B graph content.' }
          : character
      ))
    }
    const requestUrls: string[] = []
    const unregister = registerEndpoint('/api/works/stale-snapshot/graph', (event) => {
      const requestUrl = getRequestURL(event)
      requestUrls.push(requestUrl.toString())
      return requestUrl.searchParams.has('refresh') ? nextWork : staleWork
    })
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        route: '/works/stale-snapshot?unit=2',
        global: { stubs: quietStubs }
      })
      wrapper.findComponent(quietStubs.GraphToolbar).vm.$emit('select-character', 'aria')
      await flush()
      const detail = wrapper.findComponent(quietStubs.GraphDetailsDrawer)
      expect(detail.props('expectedRevisionId')).toBe('revision-1')

      detail.vm.$emit('revision-stale', 'revision-1')
      await vi.waitFor(() => expect(wrapper.text()).toContain('v2'))

      expect(wrapper.find('[data-detail-stub]').exists()).toBe(false)
      expect(requestUrls).toEqual([
        expect.not.stringContaining('refresh='),
        expect.stringContaining('refresh=1')
      ])
    } finally {
      unregister()
    }
  })

  it('focuses real details and restores the initiating semantic-list item on Escape and close', async () => {
    const unregisterGraph = registerEndpoint('/api/works/the-signal/graph', () => fictionalWork)
    const unregisterCharacter = registerEndpoint('/api/works/the-signal/characters/aria', () => ({
      schemaVersion: 1,
      work: { slug: 'the-signal', title: 'The Signal' },
      revision: fictionalWork.revision,
      character: fictionalWork.characters[0],
      faction: fictionalWork.factions[0]
    }))
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        attachTo: document.body,
        route: '/works/the-signal?unit=2',
        global: {
          stubs: {
            SpoilerControl: quietStubs.SpoilerControl,
            GraphToolbar: quietStubs.GraphToolbar
          }
        }
      })
      await wrapper.get('[data-view-list]').trigger('click')
      const characterButton = wrapper.get('[data-character-key="aria"]')
      ;(characterButton.element as HTMLElement).focus()
      await characterButton.trigger('click')
      await vi.waitFor(() => expect(document.activeElement).toBe(
        wrapper.get('[data-detail-heading]').element
      ))

      await wrapper.get('[data-detail-heading]').trigger('keydown', { key: 'Escape' })
      await vi.waitFor(() => expect(document.activeElement).toBe(characterButton.element))

      const relationshipButton = wrapper.get('[data-relationship-key="aria:friend:borin"]')
      ;(characterButton.element as HTMLElement).focus()
      await characterButton.trigger('click')
      await vi.waitFor(() => expect(wrapper.get('[data-detail-heading]').text()).toContain('Aria Venn'))
      ;(relationshipButton.element as HTMLElement).focus()
      await relationshipButton.trigger('click')
      await vi.waitFor(() => expect(document.activeElement).toBe(
        wrapper.get('[data-detail-heading]').element
      ))
      expect(wrapper.get('[data-detail-heading]').text()).toBe('关系档案')
      await wrapper.get('[data-close-details]').trigger('click')
      await vi.waitFor(() => expect(document.activeElement).toBe(relationshipButton.element))
    } finally {
      unregisterGraph()
      unregisterCharacter()
    }
  })

  it('uses the active view switch as a safe focus fallback when projection removes the trigger', async () => {
    const unregister = registerEndpoint('/api/works/the-signal/graph', () => fictionalWork)
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        attachTo: document.body,
        route: '/works/the-signal?unit=3',
        global: { stubs: quietStubs }
      })
      await wrapper.get('[data-view-list]').trigger('click')
      const list = wrapper.findComponent(quietStubs.GraphListFallback)
      const trigger = document.createElement('button')
      wrapper.element.append(trigger)
      trigger.focus()
      list.vm.$emit('select', { kind: 'relationship', key: 'aria:enemy:cato' })
      await flush()
      trigger.remove()

      wrapper.findComponent(quietStubs.SpoilerControl).vm.$emit('update:unit', 2)
      await vi.waitFor(() => expect(document.activeElement).toBe(
        wrapper.get('[data-view-list]').element
      ))
    } finally {
      unregister()
    }
  })

  it('keeps the dossier shell for a 404 and offers a route-safe way back', async () => {
    const unregister = registerEndpoint('/api/works/missing-work/graph', () => {
      throw createError({ statusCode: 404, statusMessage: 'Work not found' })
    })
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        route: '/works/missing-work',
        global: { stubs: quietStubs }
      })

      expect(wrapper.text()).toContain('作品关系档案')
      expect(wrapper.text()).toContain('没有找到这部公开作品')
      expect(wrapper.findAll('a[href="/"]').some(link => link.text().includes('返回作品目录'))).toBe(true)
    } finally {
      unregister()
    }
  })

  it('fetches and isolates a new graph when the slug changes on the mounted page', async () => {
    const nextWork = {
      ...fictionalWork,
      work: {
        ...fictionalWork.work,
        id: 'work-paper-city',
        slug: 'paper-city',
        title: 'Paper City'
      },
      revision: { id: 'revision-2', version: 2 }
    }
    const unregisterA = registerEndpoint('/api/works/the-signal/graph', () => fictionalWork)
    const unregisterB = registerEndpoint('/api/works/paper-city/graph', () => nextWork)
    try {
      const wrapper = await trackedMountSuspended(WorkPage, {
        route: '/works/the-signal?unit=3',
        global: { stubs: quietStubs }
      })
      const toolbar = wrapper.findComponent(quietStubs.GraphToolbar)
      toolbar.vm.$emit('select-character', 'cato')
      await flush()
      expect(wrapper.get('[data-projected-graph]').attributes('data-selected-key')).toBe('cato')
      expect(wrapper.get('[data-graph-toolbar]').attributes('data-search')).toBe('Cato Rusk')

      await wrapper.vm.$router.push('/works/paper-city?unit=2')
      await vi.waitFor(() => {
        expect(wrapper.get('[data-projected-graph]').attributes('data-work-slug')).toBe('paper-city')
      })

      expect(wrapper.text()).toContain('Paper City')
      expect(wrapper.get('[data-projected-graph]').attributes('data-selected-key')).toBe('')
      expect(wrapper.get('[data-graph-toolbar]').attributes('data-search')).toBe('')
    } finally {
      unregisterA()
      unregisterB()
    }
  })
})

describe('public catalogue page', () => {
  it('renders only API entries and filters them by title without invented metadata', async () => {
    const unregister = registerEndpoint('/api/works', () => ({
      schemaVersion: 1,
      works: [
        {
          id: 'work-the-signal', slug: 'the-signal', title: 'The Signal',
          unitType: 'episode', totalUnits: 4, revision: { id: 'revision-1', version: 1 }
        },
        {
          id: 'work-paper-city', slug: 'paper-city', title: '纸城',
          unitType: 'chapter', totalUnits: 12, revision: { id: 'revision-2', version: 3 }
        }
      ]
    }))
    try {
      const wrapper = await trackedMountSuspended(CataloguePage, { route: '/' })

      expect(wrapper.text()).toContain('The Signal')
      expect(wrapper.text()).toContain('纸城')
      expect(wrapper.text()).not.toMatch(/封面|年份/)

      await wrapper.get('#work-search').setValue('纸')
      await flush()
      expect(wrapper.text()).not.toContain('The Signal')
      expect(wrapper.text()).toContain('纸城')
    } finally {
      unregister()
    }
  })
})
