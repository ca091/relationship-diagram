import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import AdminWorkListPage from '../../app/pages/admin/works/index.vue'
import NewAdminWorkPage from '../../app/pages/admin/works/new.vue'

const testState = vi.hoisted(() => ({
  createWork: vi.fn(),
  navigateTo: vi.fn(),
  refresh: vi.fn(),
  useFetch: vi.fn()
}))

mockNuxtImport('navigateTo', () => testState.navigateTo)
mockNuxtImport('useFetch', () => testState.useFetch)

describe('administrator work catalogue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('$fetch', testState.createWork)
    testState.useFetch.mockReturnValue({
      data: ref({
        works: [{
          id: 'work-1',
          slug: 'the-signal',
          title: 'The Signal',
          unitType: 'episode',
          totalUnits: 4,
          updatedAt: '2026-07-21T00:00:00.000Z',
          currentPublished: { id: 'revision-2', version: 2 },
          activeRevision: {
            id: 'revision-3',
            version: 3,
            status: 'draft',
            updatedAt: '2026-07-21T01:00:00.000Z'
          },
          history: [{ id: 'revision-1', version: 1, status: 'archived' }]
        }]
      }),
      error: ref(null),
      status: ref('success'),
      refresh: testState.refresh
    })
  })

  it('shows current, active and historical versions as a linear track', async () => {
    const wrapper = await mountSuspended(AdminWorkListPage)

    expect(wrapper.text()).toContain('当前发布 v2')
    expect(wrapper.text()).toContain('编辑中草稿 v3')
    expect(wrapper.text()).toContain('1 个历史版本')
    expect(wrapper.get('[data-open-active]').attributes('href'))
      .toContain('/admin/works/work-1/revisions/revision-3')
    expect(wrapper.get('[data-open-current]').attributes('href'))
      .toContain('/admin/works/work-1/revisions/revision-2')
  })

  it('explains the empty state and links to work creation', async () => {
    testState.useFetch.mockReturnValueOnce({
      data: ref({ works: [] }),
      error: ref(null),
      status: ref('success'),
      refresh: testState.refresh
    })
    const wrapper = await mountSuspended(AdminWorkListPage)

    expect(wrapper.text()).toContain('还没有作品档案')
    expect(wrapper.get('[data-create-work]').attributes('href')).toBe('/admin/works/new')
  })

  it('creates an empty V1 draft and opens its workspace', async () => {
    testState.createWork.mockResolvedValueOnce({
      workId: 'work-1',
      revisionId: 'revision-1',
      version: 1,
      contentVersion: 1
    })
    const wrapper = await mountSuspended(NewAdminWorkPage)

    await wrapper.get('[name="title"]').setValue('The Signal')
    await wrapper.get('[name="slug"]').setValue('the-signal')
    await wrapper.get('[name="totalUnits"]').setValue(4)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(testState.createWork).toHaveBeenCalledWith('/api/admin/works', {
      method: 'POST',
      body: {
        title: 'The Signal',
        slug: 'the-signal',
        unitType: 'episode',
        totalUnits: 4
      }
    })
    expect(testState.navigateTo)
      .toHaveBeenCalledWith('/admin/works/work-1/revisions/revision-1')
  })

  it('creates V2 from the current release only when no active draft exists', async () => {
    testState.useFetch.mockReturnValueOnce({
      data: ref({
        works: [{
          id: 'work-1',
          slug: 'the-signal',
          title: 'The Signal',
          unitType: 'episode',
          totalUnits: 4,
          updatedAt: '2026-07-21T00:00:00.000Z',
          currentPublished: { id: 'revision-1', version: 1 },
          history: []
        }]
      }),
      error: ref(null),
      status: ref('success'),
      refresh: testState.refresh
    })
    testState.createWork.mockResolvedValueOnce({
      workId: 'work-1',
      revisionId: 'revision-2',
      version: 2
    })
    const wrapper = await mountSuspended(AdminWorkListPage)

    await wrapper.get('[data-create-revision]').trigger('click')
    await flushPromises()

    expect(testState.createWork).toHaveBeenCalledWith('/api/admin/works/work-1/revisions', {
      method: 'POST'
    })
    expect(testState.navigateTo)
      .toHaveBeenCalledWith('/admin/works/work-1/revisions/revision-2')
  })

  it('does not offer another revision while one is active', async () => {
    const wrapper = await mountSuspended(AdminWorkListPage)

    expect(wrapper.find('[data-create-revision]').exists()).toBe(false)
    expect(wrapper.get('[data-open-active]').text()).toContain('继续编辑')
  })
})
