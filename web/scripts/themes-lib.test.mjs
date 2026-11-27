import { describe, expect, it } from 'vitest'
import {
  appTokensCss, contrastFailures, effectiveVars, fixContrast, fontSlug, primaryFont, REQUIRED, resolve, suggestOverrides,
  themeCss, validate,
} from './themes-lib.mjs'

const colors = (overrides = {}) => ({
  ...Object.fromEntries(REQUIRED.map((key) => [key, '#888888'])),
  background: '#ffffff', card: '#ffffff', foreground: '#111111', 'chart-1': '#1d4ed8',
  ...overrides,
})

const theme = (light = colors(), dark = colors({ background: '#000000', card: '#111111', 'chart-1': '#93c5fd' })) => ({
  name: 'ocean', title: 'Ocean',
  cssVars: { theme: { 'font-sans': 'Inter, sans-serif', radius: '0.5rem' }, light, dark },
})

describe('validate', () => {
  it('accepts a complete theme', () => {
    expect(validate(theme())).toEqual([])
  })

  it('reports missing keys per mode', () => {
    const light = colors()
    delete light.ring
    delete light['chart-5']
    const problems = validate({ name: 'x', cssVars: { light, dark: { ring: '#000000' } } })
    // Dark falls back to light, so it only lacks what neither defines.
    expect(problems).toEqual(['light is missing: ring, chart-5', 'dark is missing: chart-5'])
  })

  it('needs a usable name and cssVars', () => {
    expect(validate({ name: 'Bad Name', cssVars: { light: colors() } })[0]).toMatch(/lowercase/)
    expect(validate({ name: 'x' })).toContain('no "cssVars"')
  })
})

describe('themeCss', () => {
  it('scopes shared, light and dark variables to the theme', () => {
    const css = themeCss(theme())
    expect(css).toContain(':root[data-theme="ocean"] {\n  --font-sans: Inter, sans-serif;\n  --radius: 0.5rem;\n}')
    expect(css).toMatch(/:root\[data-theme="ocean"\]:not\(\.dark\) \{\n {2}--background: #ffffff;/)
    expect(css).toMatch(/:root\[data-theme="ocean"\]\.dark \{\n {2}--background: #000000;/)
    expect(css).not.toContain(':where(')
  })

  it('merges overrides into each mode', () => {
    const css = themeCss(theme(), { light: { 'syntax-comment': '#555555' }, dark: { success: '#00ff00' } })
    const light = css.slice(css.indexOf(':not(.dark) {'), css.indexOf('"].dark {'))
    const dark = css.slice(css.indexOf('"].dark {'))
    expect(light).toContain('--syntax-comment: #555555;')
    expect(light).not.toContain('--success')
    expect(dark).toContain('--success: #00ff00;')
    expect(dark).not.toContain('--syntax-comment')
  })

  it('adds a zero-specificity fallback without overrides for the default theme', () => {
    const css = themeCss(theme(), { light: { 'syntax-comment': '#555555' } }, { fallback: true })
    expect(css).toContain(':where(:root:not(.dark)) {')
    expect(css).toContain(':where(:root.dark) {')
    const fallback = css.slice(0, css.indexOf(':root[data-theme'))
    expect(fallback).not.toContain('syntax-comment')
  })

  it('lets dark fall back to light for keys it leaves out', () => {
    const light = colors({ 'shadow-sm': '0 1px 2px black' })
    const css = themeCss(theme(light, colors({ background: '#000000' })))
    expect(css.slice(css.indexOf('"].dark {'))).toContain('--shadow-sm: 0 1px 2px black;')
  })
})

describe('resolve', () => {
  it('follows var() references and fallbacks', () => {
    const vars = { a: 'var(--b)', b: '#123456', c: 'var(--missing, #abcdef)' }
    expect(resolve('var(--a)', vars)).toBe('#123456')
    expect(resolve('var(--c)', vars)).toBe('#abcdef')
    expect(resolve('red', vars)).toBe('red')
  })

  it('rejects missing and circular references', () => {
    expect(() => resolve('var(--x)', {})).toThrow(/--x is not defined/)
    expect(() => resolve('var(--a)', { a: 'var(--b)', b: 'var(--a)' })).toThrow(/circular/)
  })
})

describe('contrast', () => {
  const tokens = { light: { 'syntax-type': 'var(--chart-1)', warning: '#975a00' }, dark: { 'syntax-type': 'var(--chart-1)', warning: '#e9a352' } }

  it('passes readable colours', () => {
    const vars = effectiveVars(theme(), tokens)
    expect(contrastFailures(vars.light, ['syntax-type', 'warning'])).toEqual([])
    expect(contrastFailures(vars.dark, ['syntax-type', 'warning'])).toEqual([])
  })

  it('fails a low-contrast chart colour, and an override fixes it', () => {
    const pale = theme(colors({ 'chart-1': '#c7d2fe' }))
    const failures = contrastFailures(effectiveVars(pale, tokens).light, ['syntax-type'])
    expect(failures.map((f) => f.surface)).toEqual(['card', 'background'])
    expect(failures[0].ratio).toBeLessThan(4.5)

    const fixed = effectiveVars(pale, tokens, { light: { 'syntax-type': '#3730a3' } })
    expect(contrastFailures(fixed.light, ['syntax-type'])).toEqual([])
  })

  it('reads oklch colours', () => {
    const vars = { card: 'oklch(1 0 0)', background: 'oklch(0.98 0 0)', x: 'oklch(0.45 0.2 260)' }
    expect(contrastFailures(vars, ['x'])).toEqual([])
  })
})

describe('fixContrast and suggestOverrides', () => {
  it('darkens on light surfaces and lightens on dark ones, keeping the hue', async () => {
    const { oklch, parse, wcagContrast } = await import('culori')
    const pale = '#f9a8d4' // pink, unreadable on white
    const fixed = fixContrast(pale, ['#ffffff', '#fafafa'])
    expect(wcagContrast(fixed, '#ffffff')).toBeGreaterThanOrEqual(4.5)
    expect(oklch(parse(fixed)).l).toBeLessThan(oklch(parse(pale)).l)
    expect(Math.abs(oklch(parse(fixed)).h - oklch(parse(pale)).h)).toBeLessThan(15)

    const dim = fixContrast('#1e3a8a', ['#0a0a0a']) // dark blue, unreadable on black
    expect(wcagContrast(dim, '#0a0a0a')).toBeGreaterThanOrEqual(4.5)
    expect(oklch(parse(dim)).l).toBeGreaterThan(oklch(parse('#1e3a8a')).l)
  })

  it('fills only failing tokens and keeps existing overrides', () => {
    const tokens = { light: { 'syntax-type': 'var(--chart-1)', warning: '#975a00' }, dark: { 'syntax-type': 'var(--chart-1)', warning: '#e9a352' } }
    const pale = theme(colors({ 'chart-1': '#c7d2fe' }))
    const out = suggestOverrides(pale, tokens, ['syntax-type', 'warning'], { light: { warning: '#123456' } })
    expect(out.light.warning).toBe('#123456')
    expect(out.light['syntax-type']).toMatch(/^#[0-9a-f]{6}$/)
    expect(out.dark).toBeUndefined() // dark already passes
    expect(contrastFailures(effectiveVars(pale, tokens, out).light, ['syntax-type'])).toEqual([])
  })
})

describe('fonts', () => {
  it('takes the first non-system family', () => {
    expect(primaryFont('"Fira Mono", ui-monospace, monospace')).toBe('Fira Mono')
    expect(primaryFont('ui-sans-serif, system-ui, sans-serif')).toBeNull()
    expect(primaryFont(undefined)).toBeNull()
  })

  it('maps a family to its fontsource package name', () => {
    expect(fontSlug('Fira Mono')).toBe('fira-mono')
    expect(fontSlug('IBM Plex Sans')).toBe('ibm-plex-sans')
  })
})

describe('appTokensCss', () => {
  it('writes defaults for both modes', () => {
    const css = appTokensCss({ light: { success: '#1d7a45' }, dark: { success: '#5cc58a' } })
    expect(css).toContain(':root:not(.dark) {\n  --success: #1d7a45;\n}')
    expect(css).toContain(':root.dark {\n  --success: #5cc58a;\n}')
  })
})
