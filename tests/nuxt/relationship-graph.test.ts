import type cytoscape from 'cytoscape'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import RelationshipGraph from '../../app/components/relationship/RelationshipGraph.client.vue'
import { cytoscapeStyles } from '../../app/features/graph/cytoscape-styles'
import { projectGraph } from '../../app/features/graph/projection'
import { fictionalWork } from '../fixtures/fictional-work'

const { cytoscapeFactory, loadCytoscape } = vi.hoisted(() => ({
  cytoscapeFactory: vi.fn(),
  loadCytoscape: vi.fn()
}))

vi.mock('cytoscape', () => ({ default: cytoscapeFactory }))
vi.mock('../../app/features/graph/load-cytoscape', () => ({ loadCytoscape }))

type InteractionType = 'tap' | 'select' | 'dbltap'
type InteractionHandler = (event: { type: InteractionType, target: FakeElement }) => void
type Point = { x: number, y: number }

class FakeElement {
  selected = false
  readonly classes = new Set<string>()
  private graphPosition: Point

  constructor(
    readonly definition: cytoscape.ElementDefinition,
    private readonly core: FakeCore
  ) {
    this.graphPosition = definition.position ? { ...definition.position } : { x: 0, y: 0 }
  }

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
    if (this.selected) return this
    this.selected = true
    this.core.dispatch('select', this)
    return this
  }

  unselect() {
    this.selected = false
    return this
  }

  position(): Point
  position(nextPosition: Point): this
  position(nextPosition?: Point): Point | this {
    if (nextPosition) {
      this.graphPosition = { ...nextPosition }
      return this
    }
    return { ...this.graphPosition }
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

  forEach(callback: (element: FakeElement) => void) {
    this.items.forEach(callback)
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
  readonly dispatchedEvents: string[] = []

  readonly batch = vi.fn((callback: () => void) => callback())
  readonly layoutRun = vi.fn()
  readonly layout = vi.fn((options: cytoscape.LayoutOptions) => ({
    options,
    run: this.layoutRun
  }))
  readonly resize = vi.fn()
  readonly fit = vi.fn()
  readonly center = vi.fn()
  readonly destroy = vi.fn()
  readonly remove = vi.fn(() => {
    const removed = new FakeCollection(this.graphElements)
    this.graphElements = []
    return removed
  })
  readonly add = vi.fn((definitions: cytoscape.ElementDefinition[]) => {
    const added = definitions.map(definition => new FakeElement(definition, this))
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
    this.graphElements = definitions.map(definition => new FakeElement(definition, this))
  }

  elements() {
    return new FakeCollection(this.graphElements)
  }

  nodes(selector?: string) {
    return new FakeCollection(this.graphElements.filter((element) => {
      if (element.data('kind') !== 'character') return false
      return selector === undefined || selector === '.character'
    }))
  }

  edges(selector?: string) {
    return new FakeCollection(this.graphElements.filter((element) => {
      if (element.data('kind') !== 'relationship') return false
      return selector === undefined || selector === '.relationship'
    }))
  }

  getElementById(id: string) {
    return new FakeCollection(this.graphElements.filter(element => element.data('id') === id))
  }

  element(id: string) {
    return this.graphElements.find(element => element.data('id') === id)
  }

  position(id: string) {
    return this.element(id)?.position()
  }

  setPosition(id: string, position: Point) {
    this.element(id)?.position(position)
  }

  dispatch(type: InteractionType, target: FakeElement) {
    this.dispatchedEvents.push(`${type}:${String(target.data('id'))}`)
    for (const listener of this.listeners) {
      if (!listener.events.split(' ').includes(type)) continue
      const kind = target.data('kind')
      if (listener.selector === 'node.character, edge.relationship'
        && kind !== 'character'
        && kind !== 'relationship') continue
      listener.handler({ type, target })
    }
  }

  trigger(type: InteractionType, id: string) {
    const target = this.element(id)
    if (!target) return

    if (type === 'tap') {
      this.dispatch('tap', target)
      // Cytoscape can synchronously follow a tap with selection for the same target.
      this.dispatch('select', target)
      return
    }
    if (type === 'dbltap') {
      this.dispatch('dbltap', target)
      return
    }
    target.select()
  }
}

const fullGraph = () => projectGraph(fictionalWork, { mode: 'full', unit: 1 })
const progressGraph = (unit: number) => projectGraph(fictionalWork, { mode: 'progress', unit })
const denseGraph = () => {
  const graph = fullGraph()
  const relationship = graph.relationships[0]
  if (!relationship) throw new Error('Expected a relationship fixture')

  return {
    ...graph,
    relationships: Array.from({ length: 50 }, (_, index) => ({
      ...relationship,
      key: `${relationship.key}:${index}`
    }))
  }
}

let latestCore: FakeCore

beforeEach(() => {
  cytoscapeFactory.mockReset()
  loadCytoscape.mockReset()
  loadCytoscape.mockResolvedValue({ default: cytoscapeFactory })
  cytoscapeFactory.mockImplementation((options: cytoscape.CytoscapeOptions) => {
    const definitions = Array.isArray(options.elements) ? options.elements : []
    latestCore = new FakeCore(definitions)
    return latestCore
  })
})

describe('RelationshipGraph', () => {
  it('shows an accessible load error and retries initialization', async () => {
    const loadError = new Error('Cytoscape download failed')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    loadCytoscape.mockRejectedValueOnce(loadError)

    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction' }
    })
    await flushPromises()

    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toContain('人物关系图加载失败')
    expect(cytoscapeFactory).not.toHaveBeenCalled()
    expect(consoleError).toHaveBeenCalledWith('Failed to initialize Cytoscape', loadError)

    loadCytoscape.mockResolvedValueOnce({ default: cytoscapeFactory })
    const retry = wrapper.get('button')
    expect(retry.text()).toBe('重试')
    await retry.trigger('click')
    await flushPromises()

    expect(cytoscapeFactory).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    wrapper.unmount()
    consoleError.mockRestore()
  })

  it('silently ignores a load failure after unmount', async () => {
    let rejectImport!: (error: Error) => void
    loadCytoscape.mockReturnValueOnce(new Promise((_, reject) => {
      rejectImport = reject
    }))
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction' }
    })
    await nextTick()
    wrapper.unmount()

    rejectImport(new Error('Cytoscape download failed after unmount'))
    await flushPromises()

    expect(cytoscapeFactory).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('does not initialize Cytoscape when its import resolves after unmount', async () => {
    let resolveImport!: (module: { default: typeof cytoscapeFactory }) => void
    loadCytoscape.mockReturnValueOnce(new Promise((resolve) => {
      resolveImport = resolve
    }))

    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction' }
    })
    await nextTick()
    wrapper.unmount()

    resolveImport({ default: cytoscapeFactory })
    await flushPromises()

    expect(cytoscapeFactory).not.toHaveBeenCalled()
  })

  it('initializes Cytoscape once with adapted elements, styles and complete saved positions', async () => {
    const graph = fullGraph()
    const wrapper = mount(RelationshipGraph, {
      props: { graph, layoutMode: 'faction' }
    })
    await flushPromises()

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
    await flushPromises()
    expect(wrapper.get('[data-relationship-graph]').attributes('data-node-count')).toBe('3')
    expect(wrapper.get('[data-relationship-graph]').attributes('data-edge-count')).toBe('2')

    wrapper.unmount()
  })

  it('falls back to a fresh compound-aware auto-layout when saved positions are incomplete', async () => {
    const graph = projectGraph({
      ...fictionalWork,
      layouts: {
        ...fictionalWork.layouts,
        faction: {
          positions: { aria: { x: 0, y: 0 }, borin: { x: 200, y: 0 } }
        }
      }
    }, { mode: 'full', unit: 1 })
    const wrapper = mount(RelationshipGraph, {
      props: { graph, layoutMode: 'faction' }
    })
    await flushPromises()

    expect(cytoscapeFactory).toHaveBeenCalledWith(expect.objectContaining({
      layout: expect.objectContaining({
        name: 'fcose',
        quality: 'default',
        animate: false,
        randomize: true
      })
    }))

    wrapper.unmount()
  })

  it('automatically rearranges dense graphs even when legacy saved positions are complete', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: denseGraph(), layoutMode: 'faction' }
    })
    await flushPromises()

    expect(cytoscapeFactory).toHaveBeenCalledWith(expect.objectContaining({
      layout: expect.objectContaining({ name: 'fcose', randomize: true })
    }))

    wrapper.unmount()
  })

  it('batch-replaces graph elements without recreating Cytoscape or rerunning layout', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction', selectedKey: 'aria' }
    })
    await flushPromises()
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

  it('preserves survivor positions and deterministically seeds newly revealed connected characters', async () => {
    const graphWithoutFreePositions = (unit: number) => projectGraph({
      ...fictionalWork,
      layouts: { faction: fictionalWork.layouts.faction }
    }, { mode: 'progress', unit })
    const wrapper = mount(RelationshipGraph, {
      props: { graph: graphWithoutFreePositions(1), layoutMode: 'free' }
    })
    await flushPromises()
    latestCore.setPosition('character:aria', { x: 120, y: 90 })

    await wrapper.setProps({ graph: graphWithoutFreePositions(2) })

    expect(latestCore.position('character:aria')).toEqual({ x: 120, y: 90 })
    const firstSeed = latestCore.position('character:borin')
    expect(firstSeed).toBeDefined()
    expect(firstSeed).not.toEqual({ x: 0, y: 0 })
    if (!firstSeed) throw new Error('Expected a seed position for Borin')
    expect(Math.hypot(firstSeed.x - 120, firstSeed.y - 90)).toBeLessThanOrEqual(160)

    await wrapper.setProps({ graph: graphWithoutFreePositions(1) })
    await wrapper.setProps({ graph: graphWithoutFreePositions(2) })

    expect(latestCore.position('character:aria')).toEqual({ x: 120, y: 90 })
    expect(latestCore.position('character:borin')).toEqual(firstSeed)
    expect(latestCore.layout).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('keeps explicit saved positions authoritative during graph-only replacements', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: progressGraph(1), layoutMode: 'faction' }
    })
    await flushPromises()
    latestCore.setPosition('character:aria', { x: 55, y: 77 })

    await wrapper.setProps({ graph: progressGraph(2) })

    expect(latestCore.position('character:aria')).toEqual({ x: 20, y: 30 })
    expect(latestCore.position('character:borin')).toEqual({ x: 120, y: 30 })
    expect(latestCore.layout).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('lays out only layout-mode switches without saved positions and supports explicit relayout', async () => {
    const factionOnlyGraph = projectGraph({
      ...fictionalWork,
      layouts: { faction: fictionalWork.layouts.faction }
    }, { mode: 'full', unit: 1 })
    const wrapper = mount(RelationshipGraph, {
      props: { graph: factionOnlyGraph, layoutMode: 'faction' }
    })
    await flushPromises()

    await wrapper.setProps({ layoutMode: 'free' })
    expect(latestCore.layout).toHaveBeenCalledTimes(1)
    expect(latestCore.layout).toHaveBeenLastCalledWith(expect.objectContaining({
      name: 'fcose',
      quality: 'default',
      animate: false,
      randomize: true
    }))
    expect(latestCore.layoutRun).toHaveBeenCalledTimes(1)

    wrapper.vm.relayout()
    await nextTick()
    expect(latestCore.layout).toHaveBeenCalledTimes(2)
    expect(latestCore.layoutRun).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-relationship-graph]').attributes('data-layout-run-count')).toBe('1')

    wrapper.unmount()
  })

  it('fits visible elements without rerunning layout and centers a stable key', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction' }
    })
    await flushPromises()

    wrapper.vm.fit()

    expect(latestCore.resize).toHaveBeenCalledTimes(1)
    expect(latestCore.fit).toHaveBeenCalledWith(latestCore.elements(), 48)
    expect(latestCore.layout).not.toHaveBeenCalled()

    expect(wrapper.vm.centerOn('aria')).toBe(true)
    expect(latestCore.center).toHaveBeenCalledWith(latestCore.getElementById('character:aria'))
    expect(wrapper.vm.centerOn('missing')).toBe(false)
    expect(latestCore.center).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })

  it('resizes Cytoscape with its container and disconnects the observer on unmount', async () => {
    const observe = vi.fn()
    const disconnect = vi.fn()
    let notifyResize = () => {}
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: ResizeObserverCallback) {
        notifyResize = () => callback([], this as unknown as ResizeObserver)
      }

      observe = observe
      disconnect = disconnect
    })

    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction' }
    })
    await flushPromises()

    expect(observe).toHaveBeenCalledWith(wrapper.get('[data-relationship-graph]').element)
    notifyResize()
    expect(latestCore.resize).toHaveBeenCalledTimes(1)
    expect(latestCore.fit).not.toHaveBeenCalled()
    expect(latestCore.layout).not.toHaveBeenCalled()

    wrapper.unmount()
    expect(disconnect).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('runs preset layout when switching to a mode with complete saved positions', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction' }
    })
    await flushPromises()

    await wrapper.setProps({ layoutMode: 'free' })

    expect(latestCore.batch).toHaveBeenCalledTimes(1)
    expect(latestCore.layout).toHaveBeenCalledTimes(1)
    expect(latestCore.layout).toHaveBeenCalledWith({ name: 'preset', fit: true, padding: 32 })
    expect(latestCore.layoutRun).toHaveBeenCalledTimes(1)
    expect(latestCore.position('character:aria')).toEqual({ x: 120, y: 130 })
    expect(latestCore.position('character:borin')).toEqual({ x: 220, y: 130 })
    expect(latestCore.position('character:cato')).toEqual({ x: 320, y: 130 })
    wrapper.unmount()
  })

  it('separates single-click focus from double-click details interactions', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction' }
    })
    await flushPromises()

    latestCore.trigger('tap', 'character:aria')
    latestCore.trigger('select', 'relationship:aria:friend:borin')
    latestCore.trigger('dbltap', 'relationship:aria:friend:borin')
    latestCore.trigger('tap', 'faction:wardens')
    latestCore.trigger('tap', 'missing-background')

    expect(wrapper.emitted('focus-character')).toEqual([['aria']])
    expect(wrapper.emitted('focus-relationship')).toEqual([['aria:friend:borin']])
    expect(wrapper.emitted('select-character')).toBeUndefined()
    expect(wrapper.emitted('select-relationship')).toEqual([['aria:friend:borin']])

    wrapper.unmount()
  })

  it('syncs controlled selection and removes interaction listeners before one destroy', async () => {
    const wrapper = mount(RelationshipGraph, {
      props: { graph: fullGraph(), layoutMode: 'faction', selectedKey: 'aria' }
    })
    await flushPromises()

    expect(latestCore.dispatchedEvents).toContain('select:character:aria')
    expect(wrapper.emitted('select-character')).toBeUndefined()
    expect(latestCore.element('character:aria')?.selected).toBe(true)
    expect(latestCore.element('character:aria')?.classes.has('is-selected')).toBe(true)
    expect(latestCore.element('relationship:aria:friend:borin')?.classes.has('is-contextual')).toBe(true)
    expect(latestCore.element('relationship:aria:enemy:cato')?.classes.has('is-contextual')).toBe(true)
    expect(latestCore.element('character:borin')?.classes.has('is-contextual')).toBe(true)
    expect(latestCore.element('character:cato')?.classes.has('is-contextual')).toBe(true)

    await wrapper.setProps({ selectedKey: 'aria:friend:borin' })
    expect(latestCore.dispatchedEvents).toContain('select:relationship:aria:friend:borin')
    expect(wrapper.emitted('select-relationship')).toBeUndefined()
    expect(latestCore.element('character:aria')?.selected).toBe(false)
    expect(latestCore.element('relationship:aria:friend:borin')?.selected).toBe(true)
    expect(latestCore.element('character:aria')?.classes.has('is-muted')).toBe(false)
    expect(latestCore.element('character:aria')?.classes.has('is-contextual')).toBe(true)
    expect(latestCore.element('character:borin')?.classes.has('is-muted')).toBe(false)
    expect(latestCore.element('character:borin')?.classes.has('is-contextual')).toBe(true)
    expect(latestCore.element('character:cato')?.classes.has('is-muted')).toBe(true)
    expect(latestCore.element('relationship:aria:enemy:cato')?.classes.has('is-muted')).toBe(true)

    wrapper.unmount()

    expect(latestCore.off).toHaveBeenCalledTimes(2)
    expect(latestCore.destroy).toHaveBeenCalledTimes(1)
  })
})
