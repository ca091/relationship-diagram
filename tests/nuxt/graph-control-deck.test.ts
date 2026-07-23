import { mount } from '@vue/test-utils'
import { defineComponent, nextTick } from 'vue'
import { describe, expect, it } from 'vitest'

import GraphControlDeck from '../../app/components/relationship/GraphControlDeck.vue'
import { fictionalWork } from '../fixtures/fictional-work'

const ButtonStub = defineComponent({
  inheritAttrs: false,
  emits: ['click'],
  template: '<button v-bind="$attrs" @click="$emit(\'click\', $event)"><slot/><slot name="trailing"/></button>'
})

const ModalStub = defineComponent({
  props: { open: Boolean },
  emits: ['update:open'],
  template: '<div v-if="open" data-modal-stub><slot name="body"/><slot name="footer"/></div>'
})

const mountDeck = () => mount(GraphControlDeck, {
  props: {
    revisionVersion: fictionalWork.revision.version,
    unitType: fictionalWork.work.unitType,
    totalUnits: fictionalWork.work.totalUnits,
    mode: 'progress',
    unit: 2,
    confirmationPending: false,
    characters: fictionalWork.characters,
    factions: fictionalWork.factions,
    factionKeys: [],
    relationshipTypes: [],
    layoutMode: 'faction',
    characterCount: 2,
    relationshipCount: 1,
    displayMode: 'graph'
  },
  global: {
    stubs: {
      UButton: ButtonStub,
      UBadge: { template: '<span><slot/></span>' },
      UCard: { template: '<section><slot name="header"/><slot/></section>' },
      UInputMenu: true,
      USelectMenu: true,
      UInputNumber: true,
      UModal: ModalStub,
      UKbd: { template: '<kbd><slot/></kbd>' },
      UTooltip: { template: '<span><slot/></span>' },
      UIcon: true
    }
  }
})

describe('GraphControlDeck', () => {
  it('shows only essential state and keeps exploration controls directly available', () => {
    const wrapper = mountDeck()

    expect(wrapper.get('[data-control-summary]').text()).not.toContain('The Signal')
    expect(wrapper.get('[data-control-summary]').text()).toContain('2 人')
    expect(wrapper.get('[data-fixed-information]').text()).toContain('进度 2 / 4')
    expect(wrapper.get('[data-fixed-information]').text()).not.toContain('简要信息')
    expect(wrapper.get('[data-fixed-reading]').text()).not.toContain('阅读边界')
    expect(wrapper.get('[data-fixed-display]').text()).not.toContain('展现方式')
    expect(wrapper.find('[data-exploration-toggle]').exists()).toBe(false)
    expect(wrapper.find('[data-content-exploration]').exists()).toBe(true)
    expect(wrapper.find('[data-character-search]').exists()).toBe(true)
    expect(wrapper.find('[data-faction-filter]').exists()).toBe(true)
    expect(wrapper.find('[data-relationship-filter]').exists()).toBe(true)
  })

  it('keeps toolbar surfaces transparent and borderless', () => {
    const wrapper = mountDeck()
    const persistentSurfacePattern = /^(?:bg-|border(?:-|$)|shadow(?:-|$)|backdrop-)/

    for (const selector of [
      '[data-control-summary]',
      '[data-fixed-information]',
      '[data-fixed-reading]',
      '[data-fixed-display]',
      '[data-content-exploration]'
    ]) {
      expect(wrapper.get(selector).classes().some(className => persistentSurfacePattern.test(className))).toBe(false)
    }

    expect(wrapper.get('[data-fit-graph]').text()).not.toContain('自适应')
    expect(wrapper.get('[data-fit-graph]').text()).toContain('F')
    expect(wrapper.get('[data-fit-graph]').attributes('aria-label')).toBe('自适应屏幕（F）')
  })

  it('emits typed progress, selection, display and fit actions', async () => {
    const wrapper = mountDeck()

    await wrapper.get('input[type="range"]').setValue('3')
    wrapper.findComponent({ name: 'UInputMenu' }).vm.$emit('update:model-value', 'aria')
    await wrapper.get('[data-view-list]').trigger('click')
    await wrapper.get('[data-fit-graph]').trigger('click')
    await nextTick()

    expect(wrapper.emitted('update:unit')?.at(-1)).toEqual([3])
    expect(wrapper.emitted('select-character')?.at(-1)).toEqual(['aria'])
    expect(wrapper.emitted('update:display-mode')?.at(-1)).toEqual(['list'])
    expect(wrapper.emitted('fit')).toHaveLength(1)
  })

  it('keeps full-graph access behind confirmation and labels the progress control', async () => {
    const wrapper = mountDeck()

    const slider = wrapper.get('input[type="range"]')
    expect(slider.attributes('aria-label')).toBe('阅读进度')
    expect(slider.attributes('aria-label')).not.toBe('Thumb')
    await wrapper.get('[data-request-full]').trigger('click')
    expect(wrapper.emitted('request-full')).toHaveLength(1)
    expect(wrapper.emitted('confirm-full')).toBeUndefined()

    await wrapper.setProps({ confirmationPending: true })
    await wrapper.get('[data-confirm-full]').trigger('click')
    expect(wrapper.emitted('confirm-full')).toHaveLength(1)
  })
})
