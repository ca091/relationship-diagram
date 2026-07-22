import { mount, RouterLinkStub } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import RevisionDiff from '../../app/components/admin/RevisionDiff.vue'
import RevisionHistory from '../../app/components/admin/RevisionHistory.vue'

describe('revision history and diff', () => {
  it('shows current, active and archived versions with workspace links', () => {
    const wrapper = mount(RevisionHistory, {
      global: { stubs: { NuxtLink: RouterLinkStub } },
      props: {
        workId: 'work-1',
        currentRevisionId: 'revision-2',
        revisions: [
          {
            id: 'revision-2', version: 2, status: 'draft', baseRevisionId: 'revision-1',
            contentVersion: 1, createdAt: '2026-07-21T01:00:00.000Z',
            updatedAt: '2026-07-21T01:00:00.000Z', publishedAt: null,
            isCurrentPublished: false
          },
          {
            id: 'revision-1', version: 1, status: 'published', baseRevisionId: null,
            contentVersion: 2, createdAt: '2026-07-21T00:00:00.000Z',
            updatedAt: '2026-07-21T00:30:00.000Z', publishedAt: '2026-07-21T00:30:00.000Z',
            isCurrentPublished: true
          }
        ]
      }
    })

    expect(wrapper.text()).toContain('v2')
    expect(wrapper.text()).toContain('编辑中草稿')
    expect(wrapper.text()).toContain('当前发布')
    expect(wrapper.findAll('a')).toHaveLength(2)
  })

  it('renders the exact server diff against the base version', () => {
    const wrapper = mount(RevisionDiff, {
      props: {
        baseVersion: 1,
        diff: {
          work: { changed: true },
          factions: { added: [], updated: [], removed: [] },
          characters: { added: ['new-person'], updated: ['hero'], removed: [] },
          relationships: { added: [], updated: ['hero:friend:guide'], removed: ['old-edge'] },
          sources: { added: [], updated: [], removed: [] },
          evidence: { added: [], updated: [], removed: [] },
          layouts: { factionChanged: false, freeChanged: true }
        }
      }
    })

    expect(wrapper.text()).toContain('相对 v1')
    expect(wrapper.text()).toContain('new-person')
    expect(wrapper.text()).toContain('old-edge')
    expect(wrapper.text()).toContain('自由布局')
  })
})
