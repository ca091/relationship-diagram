import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const readProjectFile = (path: string) => readFile(resolve(process.cwd(), path), 'utf8')

describe('application design system', () => {
  it('declares the celadon palette and project typography as Tailwind theme variables', async () => {
    const css = await readProjectFile('app/assets/css/main.css')

    expect(css).toContain('@theme static')
    expect(css).toContain('--color-celadon-600: #257b68')
    expect(css).toContain('--color-mist-900: #22362f')
    expect(css).toContain('--color-terracotta-500: #b45c45')
    expect(css).toContain('--font-serif:')
    expect(css).toContain('--text-caption: 0.6875rem')
    expect(css).toContain('--text-display: clamp(')
  })

  it('maps Nuxt UI semantic colors to the project palettes', async () => {
    const appConfig = await readProjectFile('app/app.config.ts')

    expect(appConfig).toContain("primary: 'celadon'")
    expect(appConfig).toContain("neutral: 'mist'")
    expect(appConfig).toContain("error: 'terracotta'")
  })

  it('provides separate archive and fullscreen graph layouts', async () => {
    const [defaultLayout, graphLayout, workPage] = await Promise.all([
      readProjectFile('app/layouts/default.vue'),
      readProjectFile('app/layouts/graph.vue'),
      readProjectFile('app/pages/works/[slug].vue')
    ])

    expect(defaultLayout).toContain('archive-masthead')
    expect(graphLayout).toContain('h-dvh')
    expect(graphLayout).toContain('<slot')
    expect(workPage).toContain("layout: 'graph'")
  })
})
