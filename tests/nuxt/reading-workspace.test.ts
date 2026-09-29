import { mockComponent, mountSuspended } from '@nuxt/test-utils/runtime'
import { h } from 'vue'
import { describe, expect, it, vi } from 'vitest'

import ReadingWorkspace from '../../app/components/reading/ReadingWorkspace.vue'
import { workGraphSchema } from '../../app/features/graph/graph.schema'
import { readingManifest, readingWork } from '../fixtures/reading-work'

mockComponent('RelationshipGraph', {
  props: ['graph', 'layoutMode', 'selectedKey'],
  setup(props) {
    return () => h('div', { 'data-reading-test-graph': '', 'data-unit': props.graph.projection.unit })
  }
})

describe('reading workspace', () => {
  const directory = { schemaVersion: 1 as const, manifest: readingManifest, link: { compatible: true, reason: null } }
  const response = {
    ...directory, chapter: { ...readingManifest.chapters[1]!, text: '正文第一段。\n\n正文第二段。' },
    graph: workGraphSchema.parse(readingWork)
  }

  it('overlays opaque text, preserves the graph instance on collapse and never writes reading progress', async () => {
    const storage = vi.spyOn(Storage.prototype, 'setItem')
    const wrapper = await mountSuspended(ReadingWorkspace, { props: { directory, response, selectedId: 'chapter-2' } })
    try {
      expect(wrapper.get('[data-reading-body]').text()).toContain('正文第一段。')
      const graph = wrapper.get('[data-reading-test-graph]').element
      expect(wrapper.get('[data-reading-test-graph]').attributes('data-unit')).toBe('1')
      await wrapper.get('[data-toggle-reading]').trigger('click')
      expect(wrapper.get('[data-reading-body]').attributes('style')).toContain('display: none')
      expect(wrapper.get('[data-reading-test-graph]').element).toBe(graph)
      await wrapper.get('[data-toggle-reading]').trigger('click')
      expect(wrapper.get('[data-reading-body]').isVisible()).toBe(true)
      expect(storage).not.toHaveBeenCalled()
    } finally { wrapper.unmount(); storage.mockRestore() }
  })

  it('selects chapters explicitly and marks missing original text without inventing prose', async () => {
    const wrapper = await mountSuspended(ReadingWorkspace, {
      props: { directory, response: { ...response, chapter: { ...readingManifest.chapters[3]!, text: null } }, selectedId: 'chapter-4' }
    })
    try {
      expect(wrapper.text()).toContain('本章原文缺失')
      await wrapper.get('[data-chapter-id="chapter-1"]').trigger('click')
      expect(wrapper.emitted('select-chapter')?.[0]).toEqual(['chapter-1'])
    } finally { wrapper.unmount() }
  })

  it('keeps prose readable on incompatible graph data and exposes no complete-detail endpoint', async () => {
    const wrapper = await mountSuspended(ReadingWorkspace, {
      props: { directory, response: { ...response, link: { compatible: false, reason: '版本不一致' }, graph: null }, selectedId: 'chapter-2' }
    })
    try {
      expect(wrapper.text()).toContain('正文第一段。')
      expect(wrapper.text()).toContain('版本不一致')
      expect(wrapper.find('[data-reading-test-graph]').exists()).toBe(false)
      expect(wrapper.find('input[type="range"]').exists()).toBe(false)
    } finally { wrapper.unmount() }
  })
})
