import { registerEndpoint } from '@nuxt/test-utils/runtime'
import { mount } from '@vue/test-utils'
import type { EventHandler } from 'h3'
import { nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

import GraphDetailsDrawer from '../../app/components/relationship/GraphDetailsDrawer.vue'
import GraphListFallback from '../../app/components/relationship/GraphListFallback.vue'
import { publicCharacterDetailSchema } from '../../app/features/graph/public-detail.schema'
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

const mountedDrawers: ReturnType<typeof mount>[] = []
const endpointCleanups: Array<() => void> = []
const registerDetailEndpoint = (
  kind: 'characters' | 'relationships',
  key: string,
  handler: EventHandler
) => {
  for (const endpointKey of new Set([key, encodeURIComponent(key)])) {
    endpointCleanups.push(registerEndpoint(
      `/api/works/the-signal/${kind}/${endpointKey}`,
      handler
    ))
  }
}
const mountDrawer = (props: Record<string, unknown>) => {
  const wrapper = mount(GraphDetailsDrawer, {
    attachTo: document.body,
    props: {
      slug: 'the-signal',
      unitType: 'episode',
      expectedRevisionId: 'revision-1',
      ...props
    },
    global: {
      stubs: {
        UButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        UIcon: true
      }
    }
  })
  mountedDrawers.push(wrapper)
  return wrapper
}

afterEach(() => {
  for (const wrapper of mountedDrawers.splice(0)) wrapper.unmount()
  for (const cleanup of endpointCleanups.splice(0)) cleanup()
})

describe('GraphDetailsDrawer', () => {
  it('does not request details until an entity is selected', async () => {
    const request = vi.fn()
    registerDetailEndpoint('characters', 'aria', request)

    const wrapper = mountDrawer({ selection: undefined })
    await flush()

    expect(request).not.toHaveBeenCalled()
    expect(wrapper.find('[data-graph-details]').exists()).toBe(false)
  })

  it('loads and validates character details only after selection', async () => {
    const request = vi.fn().mockResolvedValue(characterDetail)
    registerDetailEndpoint('characters', 'aria', request)

    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aria Venn'))

    expect(request).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('The Scout')
    expect(wrapper.text()).toContain('Wardens')
    expect(wrapper.html()).not.toContain('v-html')
  })

  it('offers an explicit character-focus action only for character details', async () => {
    registerDetailEndpoint('characters', 'aria', vi.fn().mockResolvedValue(characterDetail))
    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aria Venn'))

    await wrapper.get('[data-focus-character]').trigger('click')

    expect(wrapper.emitted('focus-character')).toEqual([['aria']])
  })

  it('never renders a detail response from a different published revision', async () => {
    registerDetailEndpoint('characters', 'aria', vi.fn().mockResolvedValue({
      ...characterDetail,
      revision: { id: 'revision-2', version: 2 },
      character: { ...characterDetail.character, summary: 'Revision B secret content.' }
    }))
    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })

    await vi.waitFor(() => expect(wrapper.text()).toContain('公开版本已更新'))
    expect(wrapper.text()).not.toContain('Revision B secret content.')
    expect(wrapper.emitted('revision-stale')).toEqual([['revision-1']])
  })

  it('treats a 412 detail response as a distinct stale revision state', async () => {
    registerDetailEndpoint('characters', 'aria', () => new Response(null, { status: 412 }))
    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })

    await vi.waitFor(() => expect(wrapper.text()).toContain('公开版本已更新'))
    expect(wrapper.text()).not.toContain('详情暂时无法读取')
    expect(wrapper.emitted('revision-stale')).toEqual([['revision-1']])
  })

  it('refetches the same selection when the expected graph revision changes', async () => {
    const revisionTwoDetail = {
      ...characterDetail,
      revision: { id: 'revision-2', version: 2 },
      character: { ...characterDetail.character, summary: 'Revision B synchronized content.' }
    }
    const request = vi.fn()
      .mockResolvedValueOnce(characterDetail)
      .mockResolvedValueOnce(revisionTwoDetail)
    registerDetailEndpoint('characters', 'aria', request)
    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('A Warden scout following a strange signal.'))

    await wrapper.setProps({ expectedRevisionId: 'revision-2' })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Revision B synchronized content.'))

    expect(request).toHaveBeenCalledTimes(2)
  })

  it('moves focus to the labelled heading on open and every selection change', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(characterDetail)
      .mockResolvedValueOnce(relationshipDetail)
    registerDetailEndpoint('characters', 'aria', request)
    registerDetailEndpoint('relationships', 'aria:friend:borin', request)

    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aria Venn'))
    const heading = wrapper.get('[data-detail-heading]')
    expect(document.activeElement).toBe(heading.element)
    expect(heading.text()).toContain('Aria Venn')

    ;(wrapper.get('[data-close-details]').element as HTMLElement).focus()
    await wrapper.setProps({ selection: { kind: 'relationship', key: 'aria:friend:borin' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Trusted allies'))

    expect(document.activeElement).toBe(wrapper.get('[data-detail-heading]').element)
    expect(wrapper.get('[data-detail-heading]').text()).toContain('Trusted allies')
  })

  it('emits close when Escape is pressed inside the non-modal region', async () => {
    registerDetailEndpoint('characters', 'aria', vi.fn().mockResolvedValue(characterDetail))
    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(document.activeElement).toBe(
      wrapper.get('[data-detail-heading]').element
    ))

    await wrapper.get('[data-detail-heading]').trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(wrapper.get('[data-graph-details]').attributes('aria-modal')).toBeUndefined()
  })

  it('ignores a stale character response after relationship selection changes', async () => {
    const characterRequest = deferred<typeof characterDetail>()
    const relationshipRequest = deferred<typeof relationshipDetail>()
    registerDetailEndpoint('characters', 'aria', () => characterRequest.promise)
    registerDetailEndpoint('relationships', 'aria:friend:borin', () => relationshipRequest.promise)

    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await flush()
    await wrapper.setProps({ selection: { kind: 'relationship', key: 'aria:friend:borin' } })
    relationshipRequest.resolve(relationshipDetail)
    await vi.waitFor(() => expect(wrapper.text()).toContain('Trusted allies'))

    characterRequest.resolve(characterDetail)
    await flush()

    expect(wrapper.text()).toContain('Aria Venn — Borin Hale')
    expect(wrapper.text()).toContain('无方向')
    expect(wrapper.text()).not.toContain('The Scout')
    expect(wrapper.findAll('a')).toHaveLength(0)
    expect(wrapper.text()).toContain('尚未提供可核验来源')
  })

  it('shows explicit invalid, not-found and retryable error states', async () => {
    const invalidRequest = vi.fn().mockResolvedValue({
      schemaVersion: 1,
      character: { name: 'Incomplete' }
    })
    const missingRequest = vi.fn().mockResolvedValue(new Response(null, { status: 404 }))
    const ariaRequest = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(characterDetail)
    registerDetailEndpoint('characters', 'invalid', invalidRequest)
    registerDetailEndpoint('characters', 'missing', missingRequest)
    registerDetailEndpoint('characters', 'aria', ariaRequest)

    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'invalid' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('详情数据无法识别'))

    await wrapper.setProps({ selection: { kind: 'character', key: 'missing' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('没有找到这条公开详情'))

    await wrapper.setProps({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('详情暂时无法读取'))
    await wrapper.get('[data-retry-details]').trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aria Venn'))
    expect(invalidRequest).toHaveBeenCalledTimes(1)
    expect(missingRequest).toHaveBeenCalledTimes(1)
    expect(ariaRequest).toHaveBeenCalledTimes(3)
  })

  it('is a labelled dossier region with a close control and mobile drawer hook', async () => {
    registerDetailEndpoint('characters', 'aria', vi.fn().mockResolvedValue(characterDetail))
    const wrapper = mountDrawer({ selection: { kind: 'character', key: 'aria' } })
    await vi.waitFor(() => expect(wrapper.text()).toContain('Aria Venn'))

    const drawer = wrapper.get('[data-graph-details]')
    expect(drawer.attributes('role')).toBe('region')
    expect(drawer.attributes('aria-labelledby')).toBeTruthy()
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
        unitType: 'episode',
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
    expect(relationship.text()).toContain('Aria Venn — Borin Hale')
    expect(relationship.text()).toContain('第 2 集可知')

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
    const wrapper = mount(GraphListFallback, { props: { graph, unitType: 'chapter' } })

    expect(wrapper.text()).toContain('当前筛选没有可列出的人物')
    expect(wrapper.text()).toContain('当前没有可列出的关系')
  })
})

describe('public detail payload invariants', () => {
  it('requires an optional faction to match the character faction key', () => {
    expect(publicCharacterDetailSchema.safeParse(characterDetail).success).toBe(true)
    expect(publicCharacterDetailSchema.safeParse({
      ...characterDetail,
      faction: { ...characterDetail.faction, key: 'freefolk' }
    }).success).toBe(false)
    expect(publicCharacterDetailSchema.safeParse({
      ...characterDetail,
      character: { ...characterDetail.character, factionKey: undefined },
      faction: characterDetail.faction
    }).success).toBe(false)
  })
})
