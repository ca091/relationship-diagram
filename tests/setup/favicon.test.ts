import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const projectFile = (path: string) => readFile(resolve(process.cwd(), path))

describe('application favicon', () => {
  it('ships the relationship mark as editable SVG and a multi-size ICO fallback', async () => {
    const [svgBuffer, ico, appBuffer] = await Promise.all([
      projectFile('public/favicon.svg'),
      projectFile('public/favicon.ico'),
      projectFile('app/app.vue')
    ])
    const svg = svgBuffer.toString('utf8')
    const app = appBuffer.toString('utf8')

    expect(svg.match(/<circle\b/g)).toHaveLength(3)
    expect(svg).not.toContain('<rect')
    expect(svg).toContain('cx="12"')
    expect(svg).toContain('cx="52"')
    expect(svg).toContain('#12201b')
    expect(svg).toContain('#b45c45')
    expect([...ico.subarray(0, 4)]).toEqual([0, 0, 1, 0])
    expect(ico.readUInt16LE(4)).toBeGreaterThanOrEqual(5)
    expect(app).toContain("href: '/favicon.ico'")
    expect(app).toContain("href: '/favicon.svg'")
  })
})
