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
    expect(css).toMatch(/html, body \{[^}]*font-family: var\(--font-sans\)/s)
    expect(css.match(/font-family:/g)).toHaveLength(1)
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

  it('keeps the public catalogue utility-first and uses Nuxt UI actions', async () => {
    const cataloguePage = await readProjectFile('app/pages/index.vue')

    expect(cataloguePage).not.toContain('<style scoped>')
    expect(cataloguePage).not.toMatch(/<button(?:\s|>)/)
    expect(cataloguePage).toContain('<UButton')
    expect(cataloguePage).toContain('motion-reduce:animate-none')
    expect(cataloguePage).toContain('<h3 class="font-serif')
    expect(cataloguePage).not.toContain('<span class="font-serif')
    expect(cataloguePage).not.toContain('<small class=')
    expect(cataloguePage).not.toContain('<ol v-else class=')
    expect(cataloguePage.match(/\bfont-(?:sans|serif|mono)\b/g)).toEqual([
      'font-serif',
      'font-serif'
    ])
  })
})
