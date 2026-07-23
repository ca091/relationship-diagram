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

const SliderStub = defineComponent({
  name: 'USlider',
  props: {
    modelValue: Number,
    min: Number,
    max: Number,
    step: Number
  },
  emits: ['update:model-value'],
  template: '<div role="slider"><slot/></div>'
})

const PopoverStub = defineComponent({
  name: 'UPopover',
  template: '<div data-popover-stub><slot/><slot name="content"/></div>'
})

const DropdownMenuStub = defineComponent({
  name: 'UDropdownMenu',
  props: {
    items: Array,
    filter: [Boolean, Object],
    filterFields: Array,
    content: Object
  },
  template: '<div><slot/></div>'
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
      UCheckboxGroup: true,
      UDropdownMenu: DropdownMenuStub,
      UPopover: PopoverStub,
      UInputNumber: true,
      USlider: SliderStub,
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

    expect(wrapper.get('[data-control-summary]').classes()).toContain('pointer-events-auto')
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
    expect(wrapper.findAllComponents({ name: 'UCheckboxGroup' })).toHaveLength(2)
    expect(wrapper.findAllComponents({ name: 'USelectMenu' })).toHaveLength(0)
    expect(wrapper.findAllComponents({ name: 'UInputMenu' })).toHaveLength(0)
    expect(wrapper.findAllComponents(PopoverStub)).toHaveLength(2)
    expect(wrapper.findAllComponents(DropdownMenuStub)).toHaveLength(1)
    expect(wrapper.get('[data-content-exploration]').classes()).not.toContain('basis-full')
  })

  it('does not repeat the active filter total in the graph status summary', async () => {
    const wrapper = mountDeck()

    await wrapper.setProps({ factionKeys: ['wardens'] })

    expect(wrapper.html()).not.toContain('i-lucide-list-filter')
  })

  it('keeps filter button labels free of selection counts', async () => {
    const wrapper = mountDeck()

    await wrapper.setProps({
      factionKeys: ['wardens'],
      relationshipTypes: ['friend']
    })

    expect(wrapper.get('[data-faction-filter]').attributes('label')).toBe('阵营')
    expect(wrapper.get('[data-relationship-filter]').attributes('label')).toBe('关系')
  })

  it('wraps validated checkbox filters in content-sized horizontal rows without overlap', async () => {
    const wrapper = mountDeck()
    const checkboxGroups = wrapper.findAllComponents({ name: 'UCheckboxGroup' })
    const factionGroup = checkboxGroups.find(group => group.attributes('data-faction-options') !== undefined)
    const relationshipGroup = checkboxGroups.find(group => (
      group.attributes('data-relationship-options') !== undefined
    ))

    expect(factionGroup?.props()).toEqual(expect.objectContaining({
      legend: '阵营',
      orientation: 'horizontal',
      ui: expect.objectContaining({
        fieldset: expect.stringContaining('flex-wrap'),
        legend: expect.stringContaining('basis-full'),
        item: expect.stringContaining('flex-none'),
        wrapper: expect.stringContaining('w-auto'),
        label: expect.stringContaining('break-words')
      })
    }))
    expect(relationshipGroup?.props()).toEqual(expect.objectContaining({
      legend: '关系',
      orientation: 'horizontal',
      ui: expect.objectContaining({
        fieldset: expect.stringContaining('flex-wrap'),
        legend: expect.stringContaining('basis-full')
      })
    }))
    expect(String(factionGroup?.props('ui').label)).not.toContain('whitespace-nowrap')

    factionGroup?.vm.$emit('update:model-value', ['wardens', 'unknown', 'wardens'])
    relationshipGroup?.vm.$emit('update:model-value', ['friend', 'invalid', 'friend'])
    await nextTick()

    expect(wrapper.emitted('update:faction-keys')?.at(-1)).toEqual([['wardens']])
    expect(wrapper.emitted('update:relationship-types')?.at(-1)).toEqual([['friend']])
  })

  it('uses a searchable character menu and selects its items', () => {
    const wrapper = mountDeck()
    const menu = wrapper.findComponent(DropdownMenuStub)
    const items = menu.props('items') as Array<{ label: string, onSelect: (event: Event) => void }>

    expect(menu.props('filter')).toEqual(expect.objectContaining({ placeholder: '搜索人物…' }))
    expect(menu.props('filterFields')).toEqual(['label', 'description'])
    expect(items.map(item => item.label)).toEqual(fictionalWork.characters.map(character => character.name))

    items[0]?.onSelect(new Event('select'))
    expect(wrapper.emitted('select-character')?.at(-1)).toEqual(['aria'])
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

    wrapper.findComponent(SliderStub).vm.$emit('update:model-value', 3)
    const characterItems = wrapper.findComponent(DropdownMenuStub).props('items') as Array<{
      onSelect: (event: Event) => void
    }>
    characterItems[0]?.onSelect(new Event('select'))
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

    const slider = wrapper.get('[role="slider"]')
    const sliderComponent = wrapper.findComponent(SliderStub)
    const unitInput = wrapper.findComponent({ name: 'UInputNumber' })
    expect(wrapper.find('input[type="range"]').exists()).toBe(false)
    expect(slider.attributes('aria-label')).toBe('阅读进度')
    expect(slider.attributes('aria-label')).not.toBe('Thumb')
    expect(wrapper.get('[data-fixed-reading]').classes()).toContain('flex-none')
    expect(sliderComponent.classes()).toEqual(expect.arrayContaining(['w-36', 'flex-none']))
    expect(unitInput.classes()).toEqual(expect.arrayContaining(['w-20', 'shrink-0']))
    wrapper.findComponent(SliderStub).vm.$emit('update:model-value', 3)
    expect(wrapper.emitted('update:unit')?.at(-1)).toEqual([3])
    await wrapper.get('[data-request-full]').trigger('click')
    expect(wrapper.emitted('request-full')).toHaveLength(1)
    expect(wrapper.emitted('confirm-full')).toBeUndefined()

    await wrapper.setProps({ confirmationPending: true })
    await wrapper.get('[data-confirm-full]').trigger('click')
    expect(wrapper.emitted('confirm-full')).toHaveLength(1)
  })
})
