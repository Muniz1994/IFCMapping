// npm run themes: build src/themes/generated/ from themes/sources/*.json (tweakcn registry items),
// themes/overrides/<id>.json and themes/app-tokens.json. Fails (and writes nothing) when a theme
// is incomplete, a font isn't installed, or a text colour is below 4.5:1 contrast.
//
// Add a theme: save its registry JSON from tweakcn (https://tweakcn.com/r/themes/<id>.json) as
// themes/sources/<id>.json, install its fonts (npm install @fontsource-variable/<font>), run this.
//
// `npm run themes -- --fix` first writes readable versions of failing text colours (same hue,
// adjusted lightness) into themes/overrides/<id>.json. It never changes values already there.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { formatHex, parse } from 'culori'
import {
  appTokensCss, contrastFailures, effectiveVars, fontSlug, MIN_CONTRAST, primaryFont, resolve, suggestOverrides, themeCss,
  validate,
} from './themes-lib.mjs'

const DEFAULT_THEME = 'classic'
const FIX = process.argv.includes('--fix')
const web = path.resolve(import.meta.dirname, '..')
const themesDir = path.join(web, 'themes')
const outDir = path.join(web, 'src', 'themes', 'generated')
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

const tokens = readJson(path.join(themesDir, 'app-tokens.json'))
const tokenNames = Object.keys(tokens.light).filter((k) => !k.startsWith('$'))
const errors = []
const themes = []

for (const file of readdirSync(path.join(themesDir, 'sources')).filter((f) => f.endsWith('.json')).sort()) {
  const item = readJson(path.join(themesDir, 'sources', file))
  const problems = validate(item)
  if (problems.length) {
    errors.push(`${file}: ${problems.join('; ')}`)
    continue
  }
  const overridesFile = path.join(themesDir, 'overrides', `${item.name}.json`)
  let overrides = existsSync(overridesFile) ? readJson(overridesFile) : {}
  if (FIX) {
    const fixed = suggestOverrides(item, tokens, tokenNames, overrides)
    if (JSON.stringify(fixed) !== JSON.stringify(overrides)) {
      writeFileSync(overridesFile, JSON.stringify({
        $comment: 'Readable text colours for this theme (lightness adjusted by npm run themes -- --fix). Edit freely.',
        ...fixed,
      }, null, 2) + '\n')
      console.log(`wrote ${path.relative(web, overridesFile)}`)
      overrides = fixed
    }
  }
  const vars = effectiveVars(item, tokens, overrides)

  for (const mode of ['light', 'dark']) {
    try {
      for (const f of contrastFailures(vars[mode], tokenNames)) {
        errors.push(`${item.name} (${mode}): --${f.token} is ${f.ratio}:1 on --${f.surface}; needs ${MIN_CONTRAST}:1. `
          + `Set "${f.token}" under "${mode}" in themes/overrides/${item.name}.json.`)
      }
    } catch (err) {
      errors.push(`${item.name} (${mode}): ${err.message}`)
    }
  }

  const fonts = []
  const stacks = ['light', 'dark'].flatMap((mode) => ['font-sans', 'font-mono', 'font-serif'].map((key) => vars[mode][key]))
  for (const stack of stacks) {  // both modes: a theme may use different fonts in dark mode
    const family = primaryFont(stack)
    if (!family || fonts.some((f) => f.family === family)) continue
    const slug = fontSlug(family)
    if (existsSync(path.join(web, 'node_modules', '@fontsource-variable', slug))) {
      fonts.push({ family, imports: [`@fontsource-variable/${slug}/index.css`] })
    } else if (existsSync(path.join(web, 'node_modules', '@fontsource', slug))) {
      const weights = ['400', '500', '600', '700'].filter((w) => existsSync(path.join(web, 'node_modules', '@fontsource', slug, `${w}.css`)))
      fonts.push({ family, imports: weights.map((w) => `@fontsource/${slug}/${w}.css`) })
    } else {
      errors.push(`${item.name}: font "${family}" is not installed; run: npm install @fontsource-variable/${slug} `
        + `(or @fontsource/${slug} if there is no variable version)`)
    }
  }

  const hex = (mode, name) => formatHex(parse(resolve(`var(--${name})`, vars[mode])))
  const swatches = (mode) => ({ background: hex(mode, 'background'), colors: ['primary', 'chart-2', 'chart-3'].map((n) => hex(mode, n)) })
  themes.push({
    id: item.name,
    name: item.title || item.name.replace(/(^|-)(\w)/g, (_, dash, c) => (dash ? ' ' : '') + c.toUpperCase()),
    description: item.description ?? '',
    css: themeCss(item, overrides, { fallback: item.name === DEFAULT_THEME }),
    fonts,
    swatches: { light: swatches('light'), dark: swatches('dark') },
  })
}

if (!themes.some((t) => t.id === DEFAULT_THEME)) errors.push(`the default theme "${DEFAULT_THEME}" is missing`)
if (errors.length) {
  console.error(`Themes not built:\n${errors.map((e) => `  - ${e}`).join('\n')}`)
  process.exit(1)
}

// Default first (its fallback rules must come before the named themes), then by name.
themes.sort((a, b) => (a.id === DEFAULT_THEME ? -1 : b.id === DEFAULT_THEME ? 1 : a.name.localeCompare(b.name)))

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
writeFileSync(path.join(outDir, 'app-tokens.css'), appTokensCss(tokens))
for (const theme of themes) writeFileSync(path.join(outDir, `${theme.id}.css`), theme.css)
writeFileSync(path.join(outDir, 'themes.css'),
  ['/* Generated by npm run themes; do not edit. */', '@import "./app-tokens.css";',
    ...themes.map((t) => `@import "./${t.id}.css";`)].join('\n') + '\n')
writeFileSync(path.join(outDir, 'themes.json'), JSON.stringify({
  default: DEFAULT_THEME,
  themes: themes.map(({ id, name, description, fonts, swatches }) => ({ id, name, description, fonts: fonts.map((f) => f.family), swatches })),
}, null, 2) + '\n')
writeFileSync(path.join(outDir, 'fonts.ts'), [
  '// Generated by npm run themes; do not edit. Loads a theme\'s fonts on demand.',
  'export const fontLoaders: Record<string, () => Promise<unknown>> = {',
  ...themes.map((t) => `  '${t.id}': () => Promise.all([${t.fonts.flatMap((f) => f.imports).map((i) => `import('${i}')`).join(', ')}]),`),
  '}',
  '',
].join('\n'))
console.log(`Built ${themes.length} theme(s): ${themes.map((t) => t.id).join(', ')}`)
