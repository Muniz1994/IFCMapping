// npm run icons: build the app's icon files in public/ from public/icon.svg (the drawing, as exported
// from Inkscape). Writes:
//   logo.svg       header icon in light mode (the drawing's own colours)
//   logo-dark.svg  header icon in dark mode (the lighter colours below)
//   favicon.svg    browser tab icon: the drawing's colours, the lighter ones when the OS is dark
// Only what the drawing needs is kept (viewBox, gradients, the layer transform, paths), so editor
// metadata never ships. Fails, writing nothing, if the drawing's gradient colours aren't the ones
// in DARK: a redrawn icon needs its dark colours chosen again (scripts/icons.test.mjs checks contrast).
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/** Each gradient colour of the drawing and its dark-mode version: the same hue and chroma in OKLCH,
 *  each gradient lifted by one amount until it reads on every theme's dark background. */
export const DARK = {
  '#024fa1': '#5699f1',
  '#02386f': '#4c7dba',
  '#a0378c': '#e577cd',
  '#761c5c': '#b95b99',
}

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]))
const styleProp = (style = '', name) => style.match(new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`))?.[1].trim()

/** The parts of the drawing that are shipped. */
export function parseDrawing(svg) {
  const viewBox = attrs(svg.match(/<svg\b[^>]*>/)[0]).viewBox
  if (!viewBox) throw new Error('icon.svg has no viewBox')

  const gradients = new Map()
  for (const m of svg.matchAll(/<linearGradient\b([^>]*?)(\/>|>([\s\S]*?)<\/linearGradient>)/g)) {
    const a = attrs(m[1])
    const stops = [...(m[3] ?? '').matchAll(/<stop\b[^>]*>/g)].map((s) => {
      const sa = attrs(s[0])
      return { offset: sa.offset ?? '0', color: (sa['stop-color'] ?? styleProp(sa.style, 'stop-color')).toLowerCase() }
    })
    gradients.set(a.id, { ...a, stops, href: (a['xlink:href'] ?? a.href)?.replace(/^#/, '') })
  }
  for (const g of gradients.values()) {  // inherit stops through xlink:href
    let source = g
    while (!source.stops.length && source.href) source = gradients.get(source.href)
    g.stops = source.stops
  }

  const layer = svg.match(/<g\b[^>]*>/)
  const transform = layer ? attrs(layer[0]).transform : undefined
  const paths = [...svg.matchAll(/<path\b[^>]*>/g)].map((p) => {
    const a = attrs(p[0])
    const fill = a.fill ?? styleProp(a.style, 'fill')
    return { d: a.d, gradient: fill?.match(/url\(#([^)]+)\)/)?.[1] }
  })
  for (const p of paths) {
    if (!p.d || !p.gradient || !gradients.get(p.gradient)?.stops.length) throw new Error('icon.svg: every path needs a gradient fill')
  }
  return { viewBox, gradients, transform, paths }
}

/** A minimal SVG of the drawing. `colour` maps each stop colour; `style` is extra CSS. */
export function renderIcon({ viewBox, gradients, transform, paths }, { colour = (c) => c, style = '' } = {}) {
  const used = [...new Set(paths.map((p) => p.gradient))]
  const ids = new Map(used.map((id, i) => [id, `g${i + 1}`]))
  const defs = used.map((id) => {
    const g = gradients.get(id)
    const coords = ['x1', 'y1', 'x2', 'y2', 'gradientUnits', 'gradientTransform'].filter((k) => g[k]).map((k) => ` ${k}="${g[k]}"`).join('')
    const stops = g.stops.map((s) => `<stop offset="${s.offset}" stop-color="${colour(s.color)}" class="c${s.color.slice(1)}"/>`).join('')
    return `<linearGradient id="${ids.get(id)}"${coords}>${stops}</linearGradient>`
  })
  const body = paths.map((p) => `<path fill="url(#${ids.get(p.gradient)})" d="${p.d}"/>`).join('\n')
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">`,
    ...(style ? [`<style>${style}</style>`] : []),
    `<defs>${defs.join('')}</defs>`,
    transform ? `<g transform="${transform}">\n${body}\n</g>` : body,
    '</svg>',
    '',
  ].join('\n')
}

/** The three icon files, by name. Throws if the drawing's colours don't match DARK. */
export function buildIcons(source) {
  const drawing = parseDrawing(source)
  const colours = new Set([...drawing.gradients.values()].flatMap((g) => g.stops.map((s) => s.color)))
  const unknown = [...colours].filter((c) => !DARK[c])
  const missing = Object.keys(DARK).filter((c) => !colours.has(c))
  if (unknown.length || missing.length) {
    throw new Error(`icon.svg colours changed (new: ${unknown.join(', ') || 'none'}; gone: ${missing.join(', ') || 'none'}). `
      + 'Choose their dark-mode versions in DARK in scripts/build-icons.mjs.')
  }
  const darkRules = Object.entries(DARK).map(([light, dark]) => `.c${light.slice(1)}{stop-color:${dark}}`).join('')
  return {
    'logo.svg': renderIcon(drawing),
    'logo-dark.svg': renderIcon(drawing, { colour: (c) => DARK[c] }),
    'favicon.svg': renderIcon(drawing, { style: `@media (prefers-color-scheme: dark){${darkRules}}` }),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pub = path.resolve(import.meta.dirname, '..', 'public')
  const files = buildIcons(readFileSync(path.join(pub, 'icon.svg'), 'utf8'))
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(path.join(pub, name), content)
    console.log(`public/${name}  ${content.length} bytes`)
  }
}
