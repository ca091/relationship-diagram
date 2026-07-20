import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

import GraphDetailsDrawer from '../../app/components/relationship/GraphDetailsDrawer.vue'
import GraphListFallback from '../../app/components/relationship/GraphListFallback.vue'
import { projectGraph } from '../../app/features/graph/projection'
import { fictionalWork } from '../fixtures/fictional-work'

const flush = async () => {
  await nextTick()
  await Promise.resolve()
  await nextTick()
}

const deferred = <T>() => {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

const characterDetail = {
  schemaVersion: 1,
  work: { slug: 'the-signal', title: 'The Signal' },
  revision: { id: 'revision-1', version: 1 },
  character: fictionalWork.characters[0],
  faction: fictionalWork.factions[0]
} as const

const relationshipDetail = {
  schemaVersion: 1,
  work: { slug: 'the-signal', title: 'The Signal' },
  revision: { id: 'revision-1', version: 1 },
  relationship: fictionalWork.relationships[0],
  source: { key: 'aria', name: 'Aria Venn' },
  target: { key: 'borin', name: 'Borin Hale' }
} as const

const mountDrawer = (props: Record<string, unknown>) => mount(GraphDetailsDrawer, {
  props: { slug: 'the-signal', unitType: 'episode', ...props },
  global: {
    stubs: {
      UButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      UIcon: true
    }
  }
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('GraphDetailsDrawer', () => {
  it('does not request details until an entity is selected', async () => {
    const request = vi.fn()
    vi.stubGlobal('$fetch', request)

    const wrapper = mountDrawer({ selection: undefined })
    await flush()

    expect(request).not.toHaveBeenCalled()
    expect(wrapper.find('[data-graph-details]').exists()).toBe(false)
  })

  it('loads and validates character details only after selection', async () => {
    const request = vi.fn().mockResolvedValue(characterDetail)
    vi.stubGlobal('$fetch', request)

    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aria Venn'))

    expect(request).toHaveBeenCalledWith(
      '/api/works/the-signal/characters/aria',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(wrapper.text()).toContain('The Scout')
    expect(wrapper.text()).toContain('Wardens')
    expect(wrapper.html()).not.toContain('v-html')
  })

  it('ignores a stale character response after relationship selection changes', async () => {
    const characterRequest = deferred<typeof characterDetail>()
    const relationshipRequest = deferred<typeof relationshipDetail>()
    const request = vi.fn((url: string) => (
      url.includes('/characters/') ? characterRequest.promise : relationshipRequest.promise
    ))
    vi.stubGlobal('$fetch', request)

    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await flush()
    await wrapper.setProps({ selection: { kind: 'relationship', key: 'aria:friend:borin' } })
    relationshipRequest.resolve(relationshipDetail)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Trusted allies'))

    characterRequest.resolve(characterDetail)
    await flush()

    expect(wrapper.text()).toContain('Aria Venn ↔ Borin Hale')
    expect(wrapper.text()).not.toContain('The Scout')
    expect(wrapper.findAll('a')).toHaveLength(0)
    expect(wrapper.text()).toContain('尚未提供可核验来源')
  })

  it('shows explicit invalid, not-found and retryable error states', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce({ schemaVersion: 1, character: { name: 'Incomplete' } })
      .mockRejectedValueOnce(Object.assign(new Error('missing'), { statusCode: 404 }))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(characterDetail)
    vi.stubGlobal('$fetch', request)

    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'invalid' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('详情数据无法识别'))

    await wrapper.setProps({ selection: { kind: 'character', key: 'missing' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('没有找到这条公开详情'))

    await wrapper.setProps({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('详情暂时无法读取'))
    await wrapper.get('[data-retry-details]').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aria Venn'))
    expect(request).toHaveBeenCalledTimes(4)
  })

  it('is a labelled dossier region with a close control and mobile drawer hook', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue(characterDetail))
    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aria Venn'))

    const drawer = wrapper.get('[data-graph-details]')
    expect(drawer.attributes('role')).toBe('region')
    expect(drawer.attributes('aria-labelledby')).toBeTruthy()
    expect(drawer.classes()).toContain('graph-details')
    await wrapper.get('[data-close-details]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})

describe('GraphListFallback', () => {
  it('renders semantic character and relationship buttons with resolved names', async () => {
    const graph = projectGraph(fictionalWork, { mode: 'progress', unit: 2 })
    const wrapper = mount(GraphListFallback, {
      props: {
        graph,
        selection: { kind: 'relationship', key: 'aria:friend:borin' }
      }
    })

    expect(wrapper.get('h3').text()).toContain('人物')
    expect(wrapper.text()).toContain('Aria Venn')
    expect(wrapper.text()).toContain('Borin Hale')
    const relationship = wrapper.get('[data-relationship-key="aria:friend:borin"]')
    expect(relationship.attributes('aria-label')).toContain('Aria Venn')
    expect(relationship.attributes('aria-label')).toContain('Borin Hale')
    expect(relationship.attributes('aria-pressed')).toBe('true')

    await wrapper.get('[data-character-key="aria"]').trigger('click')
    expect(wrapper.emitted('select')?.[0]).toEqual([{ kind: 'character', key: 'aria' }])
    await relationship.trigger('click')
    expect(wrapper.emitted('select')?.[1]).toEqual([
      { kind: 'relationship', key: 'aria:friend:borin' }
    ])
  })

  it('renders honest empty states', () => {
    const graph = projectGraph(fictionalWork, {
      mode: 'progress', unit: 1, factionKeys: ['freefolk']
    })
    const wrapper = mount(GraphListFallback, { props: { graph } })

    expect(wrapper.text()).toContain('当前筛选没有可列出的人物')
    expect(wrapper.text()).toContain('当前没有可列出的关系')
  })
})
