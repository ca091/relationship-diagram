import { mockComponent, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import { createError } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import SpoilerControl from '../../app/components/relationship/SpoilerControl.vue'
import { useGraphViewState } from '../../app/composables/useGraphViewState'
import CataloguePage from '../../app/pages/index.vue'
import WorkPage from '../../app/pages/works/[slug].vue'
import { fictionalWork } from '../fixtures/fictional-work'

mockComponent('RelationshipGraph', {
  props: ['graph', 'layoutMode', 'selectedKey'],
  setup(props) {
    return () => h('div', {
      'data-projected-graph': '',
      'data-character-count': props.graph.characters.length,
      'data-relationship-count': props.graph.relationships.length,
      'data-projection-mode': props.graph.projection.mode,
      'data-projection-unit': props.graph.projection.unit,
      'data-layout-mode': props.layoutMode
    })
  }
})

const flush = async () => {
  await nextTick()
  await Promise.resolve()
  await nextTick()
}

beforeEach(() => {
  window.localStorage.clear()
})

const mountState = ({
  workKey = 'the-signal',
  totalUnits = 4,
  query = {},
  stored,
  storedByWork
}: {
  workKey?: string
  totalUnits?: number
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
  const total = ref(totalUnits)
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

    expect(graphState.state).toMatchObject({ mode: 'progress', unit: 3, layoutMode: 'faction' })
    expect(graphState.state.focusCharacterKey).toBeUndefined()
    expect(route.query).toEqual({ unit: '3', layout: 'faction', campaign: 'reader' })
    expect(replace).toHaveBeenCalledTimes(1)

    route.query = { campaign: 'next' }
    await flush()

    expect(graphState.state).toMatchObject({ unit: 3, layoutMode: 'faction' })
    expect(route.query).toEqual({ campaign: 'next', unit: '3', layout: 'faction' })
    expect(replace).toHaveBeenCalledTimes(2)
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
      props: ['characterCount', 'relationshipCount', 'layoutMode'],
      emits: [
        'update:search', 'update:faction-keys', 'update:relationship-types',
        'update:layout-mode', 'select-character', 'clear-focus'
      ],
      template: '<div data-graph-toolbar :data-character-count="characterCount" :data-relationship-count="relationshipCount" />'
    })
  }

  it('validates the API payload, projects the route unit and passes only projected data to the graph', async () => {
    const unregister = registerEndpoint('/api/works/the-signal/graph', () => fictionalWork)
    try {
      const wrapper = await mountSuspended(WorkPage, {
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
      const wrapper = await mountSuspended(WorkPage, {
        route: '/works/invalid-work',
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
      const wrapper = await mountSuspended(WorkPage, {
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

  it('keeps the dossier shell for a 404 and offers a route-safe way back', async () => {
    const unregister = registerEndpoint('/api/works/missing-work/graph', () => {
      throw createError({ statusCode: 404, statusMessage: 'Work not found' })
    })
    try {
      const wrapper = await mountSuspended(WorkPage, {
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
      const wrapper = await mountSuspended(CataloguePage, { route: '/' })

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
