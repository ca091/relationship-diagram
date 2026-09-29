import { mockComponent, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { createError } from 'h3'
import { h } from 'vue'
import { describe, expect, it, vi } from 'vitest'

import ReadingPage from '../../app/pages/list/[id].vue'
import ReadingCatalogue from '../../app/pages/list/index.vue'
import { workGraphSchema } from '../../app/features/graph/graph.schema'
import { projectGraph } from '../../app/features/graph/projection'
import { readingManifest, readingTexts, readingWork } from '../fixtures/reading-work'

mockComponent('RelationshipGraph', {
  props: ['graph'],
  setup(props) { return () => h('div', { 'data-reading-projection': props.graph.projection.unit }) }
})

describe('reading routes', () => {
  const directory = { schemaVersion: 1, manifest: readingManifest, link: { compatible: true, reason: null } }
  it('defaults to the first chapter, follows URL selection, rereads revisited chapters and handles unknown IDs', async () => {
    const loadDirectory = vi.fn(() => directory)
    const unregister = [registerEndpoint('/api/reading/the-signal', loadDirectory)]
    const requests: string[] = []
    for (const chapter of readingManifest.chapters) {
      unregister.push(registerEndpoint(`/api/reading/the-signal/chapters/${chapter.id}`, () => {
        requests.push(chapter.id)
        return {
          ...directory, chapter: { ...chapter, text: chapter.file ? readingTexts[chapter.file as keyof typeof readingTexts] : null },
          graph: projectGraph(workGraphSchema.parse(readingWork), { mode: 'progress', unit: chapter.graphUnit - 1 })
        }
      }))
    }
    unregister.push(registerEndpoint('/api/reading/the-signal/chapters/unknown', () => { throw createError({ statusCode: 404 }) }))
    const wrapper = await mountSuspended(ReadingPage, { route: '/list/the-signal' })
    try {
      expect(wrapper.get('[data-reading-projection]').attributes('data-reading-projection')).toBe('0')
      await wrapper.vm.$router.push('/list/the-signal?chapter=chapter-3')
      await vi.waitFor(() => expect(wrapper.get('[data-reading-projection]').attributes('data-reading-projection')).toBe('2'))
      expect(loadDirectory).toHaveBeenCalledTimes(1)
      await wrapper.vm.$router.push('/list/the-signal?chapter=chapter-1')
      await vi.waitFor(() => expect(requests.filter(id => id === 'chapter-1')).toHaveLength(2))
      expect(loadDirectory).toHaveBeenCalledTimes(1)
      await wrapper.vm.$router.push('/list/the-signal?chapter=unknown')
      await vi.waitFor(() => expect(wrapper.text()).toContain('没有找到指定章节'))
      expect(loadDirectory).toHaveBeenCalledTimes(2)
      expect(wrapper.find('[data-reading-projection]').exists()).toBe(false)
      expect(wrapper.find('[data-chapter-id="chapter-2"]').exists()).toBe(true)
    } finally { wrapper.unmount(); unregister.forEach(remove => remove()) }
  })

  it('validates and searches the reading catalogue and links to slug routes', async () => {
    const unregister = registerEndpoint('/api/reading', () => ({ schemaVersion: 1, works: [
      { slug: 'the-signal', title: 'The Signal', editionTitle: '测试四章本', chapterCount: 4 },
      { slug: 'paper-city', title: '纸城', editionTitle: '测试本', chapterCount: 3 }
    ] }))
    const wrapper = await mountSuspended(ReadingCatalogue, { route: '/list' })
    try {
      expect(wrapper.get('a[href="/list/the-signal"]').text()).toContain('The Signal')
      await wrapper.get('input').setValue('纸')
      expect(wrapper.find('a[href="/list/the-signal"]').exists()).toBe(false)
      expect(wrapper.get('a[href="/list/paper-city"]').text()).toContain('纸城')
    } finally { wrapper.unmount(); unregister() }
  })
})
