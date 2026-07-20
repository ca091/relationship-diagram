import type cytoscape from 'cytoscape'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import RelationshipGraph from '../../app/components/relationship/RelationshipGraph.client.vue'
import { cytoscapeStyles } from '../../app/features/graph/cytoscape-styles'
import { projectGraph } from '../../app/features/graph/projection'
import { fictionalWork } from '../fixtures/fictional-work'

const cytoscapeFactory = vi.hoisted(() => vi.fn())

vi.mock('cytoscape', () => ({ default: cytoscapeFactory }))

type InteractionHandler = (event: { target: FakeElement }) => void

class FakeElement {
  selected = false
  readonly classes = new Set<string>()

  constructor(readonly definition: cytoscape.ElementDefinition) {}

  data(key: string): unknown {
    return this.definition.data[key]
  }

  addClass(classNames: string) {
    for (const className of classNames.split(' ').filter(Boolean)) this.classes.add(className)
    return this
  }

  removeClass(classNames: string) {
    for (const className of classNames.split(' ').filter(Boolean)) this.classes.delete(className)
    return this
  }

  select() {
    this.selected = true
    return this
  }

  unselect() {
    this.selected = false
    return this
  }
}

class FakeCollection {
  constructor(readonly items: FakeElement[]) {}

  get length() {
    return this.items.length
  }

  addClass(classNames: string) {
    this.items.forEach(item => item.addClass(classNames))
    return this
  }

  removeClass(classNames: string) {
    this.items.forEach(item => item.removeClass(classNames))
    return this
  }

  select() {
    this.items.forEach(item => item.select())
    return this
  }

  unselect() {
    this.items.forEach(item => item.unselect())
    return this
  }
}

class FakeCore {
  private graphElements: FakeElement[]
  private readonly listeners: Array<{
    events: string
    selector: string
    handler: InteractionHandler
  }> = []

  readonly batch = vi.fn((callback: () => void) => callback())
  readonly layoutRun = vi.fn()
  readonly layout = vi.fn((options: cytoscape.LayoutOptions) => ({
    options,
    run: this.layoutRun
  }))
  readonly destroy = vi.fn()
  readonly remove = vi.fn(() => {
    const removed = new FakeCollection(this.graphElements)
    this.graphElements = []
    return removed
  })
  readonly add = vi.fn((definitions: cytoscape.ElementDefinition[]) => {
    const added = definitions.map(definition => new FakeElement(definition))
    this.graphElements.push(...added)
    return new FakeCollection(added)
  })
  readonly on = vi.fn((events: string, selector: string, handler: InteractionHandler) => {
    this.listeners.push({ events, selector, handler })
    return this
  })
  readonly off = vi.fn((events: string, selector: string, handler: InteractionHandler) => {
    const index = this.listeners.findIndex(listener => (
      listener.events === events && listener.selector === selector && listener.handler === handler
    ))
    if (index >= 0) this.listeners.splice(index, 1)
    return this
  })

  constructor(definitions: cytoscape.ElementDefinition[]) {
    this.graphElements = definitions.map(definition => new FakeElement(definition))
  }

  elements() {
    return new FakeCollection(this.graphElements)
  }

  getElementById(id: string) {
    return new FakeCollection(this.graphElements.filter(element => element.data('id') === id))
  }

  element(id: string) {
    return this.graphElements.find(element => element.data('id') === id)
  }

  trigger(type: 'tap' | 'select', id: string) {
    const target = this.element(id)
    if (!target) return

    for (const listener of this.listeners) {
      if (!listener.events.split(' ').includes(type)) continue
      const kind = target.data('kind')
      if (listener.selector === 'node.character, edge.relationship'
        && kind !== 'character'
        && kind !== 'relationship') continue
      listener.handler({ target })
    }
  }
}

const fullGraph = () => projectGraph(fictionalWork, { mode: 'full', unit: 1 })
const progressGraph = (unit: number) => projectGraph(fictionalWork, { mode: 'progress', unit })

let latestCore: FakeCore

beforeEach(() => {
  cytoscapeFactory.mockReset()
  cytoscapeFactory.mockImplementation((options: cytoscape.CytoscapeOptions) => {
    const definitions = Array.isArray(options.elements) ? options.elements : []
    latestCore = new FakeCore(definitions)
    return latestCore
  })
})

describe('RelationshipGraph', () => {
  it('initializes Cytoscape once with adapted elements, styles and complete saved positions', async () => {
    const graph = fullGraph()
    const wrapper = mount(RelationshipGraph, {
      props: { graph, layoutMode: 'faction' }
    })
    await nextTick()

    expect(cytoscapeFactory).toHaveBeenCalledTimes(1)
    expect(cytoscapeFactory).toHaveBeenCalledWith(expect.objectContaining({
      container: wrapper.get('[data-relationship-graph]').element,
      style: cytoscapeStyles,
      layout: { name: 'preset', fit: true, padding: 32 }
    }))
    const options = cytoscapeFactory.mock.calls[0]?.[0] as cytoscape.CytoscapeOptions
    expect(Array.isArray(options.elements) && options.elements.map(element => element.data.id)).toEqual([
      'faction:wardens',
      'faction:freefolk',
      'character:aria',
      'character:borin',
      'character:cato',
      'relationship:aria:friend:borin',
      'relationship:aria:enemy:cato'
    ])

    wrapper.unmount()
  })

  it('falls back to deterministic auto-layout when saved positions do not cover every character', async () => {
    const graph = projectGraph({
      ...fictionalWork,
      layout: {
        mode: 'faction',
        positions: { aria: { x: 0, y: 0 }, borin: { x: 200, y: 0 } }
      }
    }, { mode: 'full', unit: 1 })
    const wrapper = mount(RelationshipGraph, {
      props: { graph, layoutMode: 'faction' }
    })
    await nextTick()

    expect(cytoscapeFactory).toHaveBeenCalledWith(expect.objectContaining({
      layout: expect.objectContaining({ name: 'cose', animate: false, randomize: false })
    }))

    wrapper.unmount()
  })

  it('batch-replaces graph elements without recreating Cytoscape or rerunning layout', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction', selectedKey: 'aria' }
    })
    await nextTick()
    expect(latestCore.element('character:aria')?.selected).toBe(true)

    await wrapper.setProps({ graph: progressGraph(2) })

    expect(cytoscapeFactory).toHaveBeenCalledTimes(1)
    expect(latestCore.batch).toHaveBeenCalledTimes(1)
    expect(latestCore.remove).toHaveBeenCalledTimes(1)
    expect(latestCore.add).toHaveBeenCalledTimes(1)
    expect(latestCore.layout).not.toHaveBeenCalled()
    expect(latestCore.element('character:aria')?.selected).toBe(true)
    expect(latestCore.element('character:cato')).toBeUndefined()

    wrapper.unmount()
  })

  it('lays out only layout-mode switches without saved positions and supports explicit relayout', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction' }
    })
    await nextTick()

    await wrapper.setProps({ layoutMode: 'free' })
    expect(latestCore.layout).toHaveBeenCalledTimes(1)
    expect(latestCore.layout).toHaveBeenLastCalledWith(expect.objectContaining({
      name: 'cose',
      animate: false,
      randomize: false
    }))
    expect(latestCore.layoutRun).toHaveBeenCalledTimes(1)

    wrapper.vm.relayout()
    expect(latestCore.layout).toHaveBeenCalledTimes(2)
    expect(latestCore.layoutRun).toHaveBeenCalledTimes(2)

    wrapper.unmount()
  })

  it('does not rerun layout when switching to a mode with complete saved positions', async () => {
    const freeGraph = projectGraph({
      ...fictionalWork,
      layout: { ...fictionalWork.layout, mode: 'free' as const }
    }, { mode: 'full', unit: 1 })
    const wrapper = mount(RelationshipGraph, {
      props: { graph: freeGraph, layoutMode: 'faction' }
    })
    await nextTick()

    await wrapper.setProps({ layoutMode: 'free' })

    expect(latestCore.batch).toHaveBeenCalledTimes(1)
    expect(latestCore.layout).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('emits bare stable keys for character and relationship interactions only', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction' }
    })
    await nextTick()

    latestCore.trigger('tap', 'character:aria')
    latestCore.trigger('select', 'relationship:aria:friend:borin')
    latestCore.trigger('tap', 'faction:wardens')
    latestCore.trigger('tap', 'missing-background')

    expect(wrapper.emitted('select-character')).toEqual([['aria']])
    expect(wrapper.emitted('select-relationship')).toEqual([['aria:friend:borin']])

    wrapper.unmount()
  })

  it('syncs controlled selection and removes interaction listeners before one destroy', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction', selectedKey: 'aria' }
    })
    await nextTick()

    expect(latestCore.element('character:aria')?.selected).toBe(true)
    expect(latestCore.element('character:aria')?.classes.has('is-selected')).toBe(true)

    await wrapper.setProps({ selectedKey: 'aria:friend:borin' })
    expect(latestCore.element('character:aria')?.selected).toBe(false)
    expect(latestCore.element('relationship:aria:friend:borin')?.selected).toBe(true)

    wrapper.unmount()

    expect(latestCore.off).toHaveBeenCalledTimes(1)
    expect(latestCore.destroy).toHaveBeenCalledTimes(1)
  })
})
