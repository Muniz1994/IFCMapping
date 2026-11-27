import { readdirSync, readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { wcagContrast } from 'culori'
import { describe, expect, it } from 'vitest'
import { buildIcons, DARK } from './build-icons.mjs'
import { effectiveVars, resolve } from './themes-lib.mjs'

/** WCAG 2 minimum for graphics that identify something (1.4.11). */
const MIN_ICON_CONTRAST = 3

const web = path.resolve(import.meta.dirname, '..')
const pub = path.join(web, 'public')
const themesDir = path.join(web, 'themes')
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
const icon = (name) => readFileSync(path.join(pub, name), 'utf8')
const stopColours = (svg) => [...new Set([...svg.matchAll(/<stop\b[^>]*stop-color="([^"]+)"/g)].map((m) => m[1].toLowerCase()))]

/** Every shipped theme's page background, per mode, as the browser sees it. */
function backgrounds() {
  const tokens = readJson(path.join(themesDir, 'app-tokens.json'))
  return readdirSync(path.join(themesDir, 'sources')).filter((f) => f.endsWith('.json')).map((file) => {
    const item = readJson(path.join(themesDir, 'sources', file))
    const overridesFile = path.join(themesDir, 'overrides', file)
    const vars = effectiveVars(item, tokens, existsSync(overridesFile) ? readJson(overridesFile) : {})
    return { theme: item.name, light: resolve(vars.light.background, vars.light), dark: resolve(vars.dark.background, vars.dark) }
  })
}

/** Icon colours below the minimum against a theme background in that mode. */
function failures(colours, mode) {
  return backgrounds().flatMap((bg) => colours
    .map((colour) => ({ theme: bg.theme, mode, colour, ratio: +wcagContrast(colour, bg[mode]).toFixed(2) }))
    .filter((f) => !(f.ratio >= MIN_ICON_CONTRAST)))
}

describe('app icon', () => {
  it('is readable on every theme in light mode', () => {
    expect(failures(stopColours(icon('logo.svg')), 'light')).toEqual([])
  })

  it('is readable on every theme in dark mode', () => {
    expect(failures(stopColours(icon('logo-dark.svg')), 'dark')).toEqual([])
  })

  it('reports a dark colour that is too dark', () => {
    const found = failures(['#02386f'], 'dark')
    expect(found.length).toBe(backgrounds().length)
    expect(found[0].ratio).toBeLessThan(MIN_ICON_CONTRAST)
  })

  it('uses the dark variant colours for the tab icon when the OS is dark', () => {
    const favicon = icon('favicon.svg')
    const rule = favicon.match(/@media \(prefers-color-scheme: dark\)\{(.*?)\}<\/style>/)?.[1] ?? ''
    expect([...rule.matchAll(/stop-color:(#[0-9a-f]{6})/g)].map((m) => m[1]).sort()).toEqual(stopColours(icon('logo-dark.svg')).sort())
    expect(stopColours(favicon).sort()).toEqual(Object.keys(DARK).sort())
  })

  it('ships files that match the drawing (run npm run icons after changing public/icon.svg)', () => {
    const built = buildIcons(icon('icon.svg'))
    for (const [name, content] of Object.entries(built)) expect(icon(name), name).toBe(content)
  })

  it('refuses a redrawn icon with new colours', () => {
    expect(() => buildIcons(icon('icon.svg').replace('#024fa1', '#123456'))).toThrow(/colours changed/)
  })
})
