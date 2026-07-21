import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ImportPreview from '../../app/components/admin/import/ImportPreview.vue'
import type { ImportPreviewDTO } from '../../app/features/admin/content'

const preview = {
  revisionId: 'revision-1',
  contentVersion: 1,
  previewHash: 'a'.repeat(64),
  diff: {
    work: { changed: true },
    factions: { added: ['wardens'], updated: [], removed: [] },
    characters: { added: ['aria', 'borin'], updated: [], removed: ['old-person'] },
    relationships: { added: ['aria:friend:borin'], updated: [], removed: ['old-edge'] },
    sources: { added: ['guide'], updated: [], removed: [] },
    evidence: { added: [], updated: [], removed: [] },
    layouts: { factionChanged: true, freeChanged: true }
  },
  issues: [{
    id: 'relationship.missing_evidence:relationship:aria:friend:borin',
    code: 'relationship.missing_evidence',
    severity: 'warning',
    entityKind: 'relationship',
    entityKey: 'aria:friend:borin',
    message: '人工关系尚未关联来源'
  }]
} satisfies ImportPreviewDTO

describe('JSON import preview', () => {
  it('previews raw JSON without treating it as HTML', async () => {
    const wrapper = mount(ImportPreview, { props: { preview: null, pending: false } })
    await wrapper.get('textarea').setValue('{"title":"<b>unsafe</b>"}')
    await wrapper.get('[data-import-preview]').trigger('click')

    expect(wrapper.emitted('preview')?.[0]).toEqual(['{"title":"<b>unsafe</b>"}'])
    expect(wrapper.html()).not.toContain('<b>unsafe</b>')
  })

  it('shows exact replacement counts and requires removal/warning confirmation', async () => {
    const wrapper = mount(ImportPreview, { props: { preview, pending: false } })
    await wrapper.get('textarea').setValue('{"schemaVersion":1}')

    expect(wrapper.text()).toContain('新增 2')
    expect(wrapper.text()).toContain('删除 1')
    expect(wrapper.text()).toContain('人工关系尚未关联来源')
    expect(wrapper.get('[data-import-commit]').attributes('disabled')).toBeDefined()

    const confirmations = wrapper.findAll('input[type="checkbox"]')
    await confirmations[0]!.setValue(true)
    await confirmations[1]!.setValue(true)
    expect(wrapper.get('[data-import-commit]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-import-commit]').trigger('click')
    expect(wrapper.emitted('commit')?.[0]?.[0]).toMatchObject({
      rawJson: '{"schemaVersion":1}',
      contentVersion: 1,
      previewHash: 'a'.repeat(64)
    })
  })

  it('rejects input over 1 MiB before emitting preview', async () => {
    const wrapper = mount(ImportPreview, { props: { preview: null, pending: false } })
    await wrapper.get('textarea').setValue('x'.repeat(1024 * 1024 + 1))
    await wrapper.get('[data-import-preview]').trigger('click')

    expect(wrapper.emitted('preview')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('1 MiB')
  })
})
