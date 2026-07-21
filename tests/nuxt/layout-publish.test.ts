import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import PublishChecklist from '../../app/components/admin/PublishChecklist.vue'
import type { RevisionValidationDTO } from '../../app/features/admin/content'

const validation = {
  revisionId: 'revision-1',
  contentVersion: 2,
  issues: [{
    id: 'relationship.missing_evidence:relationship:aria:friend:borin',
    code: 'relationship.missing_evidence',
    severity: 'warning',
    entityKind: 'relationship',
    entityKey: 'aria:friend:borin',
    message: '人工关系尚未关联来源'
  }]
} satisfies RevisionValidationDTO

describe('publish checklist', () => {
  it('requires fresh validation before review', () => {
    const wrapper = mount(PublishChecklist, {
      props: {
        revisionStatus: 'draft',
        revisionVersion: 1,
        contentVersion: 2,
        validation: null,
        pending: false
      }
    })

    expect(wrapper.get('[data-submit-review]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-publish]').attributes('disabled')).toBeDefined()
  })

  it('submits a clean draft for review', async () => {
    const wrapper = mount(PublishChecklist, {
      props: {
        revisionStatus: 'draft',
        revisionVersion: 1,
        contentVersion: 2,
        validation,
        pending: false
      }
    })

    await wrapper.get('[data-submit-review]').trigger('click')
    expect(wrapper.emitted('submit-review')).toHaveLength(1)
  })

  it('publishes review only after every warning is acknowledged', async () => {
    const wrapper = mount(PublishChecklist, {
      props: {
        revisionStatus: 'review',
        revisionVersion: 1,
        contentVersion: 2,
        validation,
        pending: false
      }
    })

    expect(wrapper.text()).toContain('发布 v1')
    expect(wrapper.get('[data-publish]').attributes('disabled')).toBeDefined()
    await wrapper.get('input[type="checkbox"]').setValue(true)
    await wrapper.get('[data-publish]').trigger('click')

    expect(wrapper.emitted('publish')?.[0]?.[0]).toEqual({
      acknowledgedWarningIds: [validation.issues[0]!.id]
    })
  })
})
