# Design

## Context

- The header brand is a lucide `BoxIcon` tinted `text-primary` plus "IFCMapping" in gradient text (`web/src/features/header/Header.tsx`). The favicon is an inline `data:` SVG emoji in `web/index.html`.
- `web/public/icon.svg` is an Inkscape export: two paths, each filled with a two-stop linear gradient (blue #024fa1 → #02386f, magenta #a0378c → #761c5c), plus about 3 KB of editor metadata, and a size given in millimetres.
- Vite copies `web/public/` to the root of `web/dist/`, and FastAPI serves `web/dist/` at `/`, so `/name.svg` works in the app and offline.
- Light/dark is the `.dark` class on `<html>`, set before first paint by the script in `index.html`. Tailwind's `dark:` variant is `&:is(.dark *)` (`web/src/themes/base.css`).
- Theme colours come from `web/themes/sources/*.json` plus `overrides/`, and `effectiveVars()` in `web/scripts/themes-lib.mjs` resolves them per mode. `culori` (`wcagContrast`) is already a dependency, and `web/scripts/themes-lib.test.mjs` runs under `npm test`.

## Goals / Non-Goals

**Goals:**
- One drawing, three shipped files that can't drift apart, regenerated with one command when the drawing changes.
- The icon is readable on every theme in both modes, and a test enforces it.

**Non-Goals:**
- Tinting the icon with each theme's colours: the icon keeps its own brand colours (variant B in the exploration).
- PNG favicons, an `apple-touch-icon`, or a web manifest. The app runs locally in a desktop browser, where SVG favicons are supported.
- Changing the page title or any other branding.

## Decisions

### 1. Generate the shipped SVGs from the source with a script

`web/scripts/build-icons.mjs` (run with `npm run icons`) reads `web/public/icon.svg` and writes:

| File | Gradient stops | Used by |
|---|---|---|
| `web/public/logo.svg` | original | header, light mode |
| `web/public/logo-dark.svg` | lighter | header, dark mode |
| `web/public/favicon.svg` | original, plus an `@media (prefers-color-scheme: dark)` rule that switches to the lighter stops | browser tab |

Cleaning removes the XML declaration, comments, the `sodipodi:namedview` element, and all `inkscape:*` / `sodipodi:*` attributes and namespaces. It replaces the millimetre `width`/`height` with the `viewBox`, so the image scales to its CSS size. The stop colours are found by their current values and mapped through one table in the script:

| Original | Dark variant |
|---|---|
| #024fa1 | #5699f1 |
| #02386f | #4c7dba |
| #a0378c | #e577cd |
| #761c5c | #b95b99 |

The dark colours raise each gradient's lightness by the same amount in OKLCH, keeping hue and chroma, until its darker stop reaches about 3.5:1 against the lightest dark background (retro-arcade). The script fails if any original stop is missing from the source, so a redrawn icon with new colours can't silently ship with the old variant table. Generated files are committed, like `web/src/themes/generated/`.

*Alternatives considered:*
- **Hand-cleaned files:** fine once, but the three copies of the path data drift when the drawing changes.
- **Inline React SVG with CSS-variable stops:** a single element, but it needs a fourth copy of the path data in source code, and the favicon still needs its own file.
- **svgo:** a new dependency for a fixed, known input. A few targeted removals are enough.

### 2. Header: two images, switched by the dark variant

```tsx
<img src="/logo.svg" alt="IFCMapping" className="size-6 dark:hidden" />
<img src="/logo-dark.svg" alt="IFCMapping" className="hidden size-6 dark:block" />
```

Both images get `alt="IFCMapping"`. The hidden one has `display: none`, which removes it from the accessibility tree, so the name is announced exactly once in either mode. Using `.dark` follows the app's mode, and the class is set before first paint, so the wrong logo never flashes. Both files are small, so loading both is negligible.

The header's text block is removed. The form/template line then follows the icon directly, with the existing `gap-3`.

### 3. Favicon follows the operating system

A tab icon is drawn by the browser outside the page, so it can't see the `.dark` class. An SVG favicon can contain a `prefers-color-scheme` media query, which Chromium and Firefox evaluate against the browser's or OS's appearance. Browsers that ignore it get the original colours, which is the same as option A and acceptable for a 16px tab icon. The `index.html` link becomes `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`.

### 4. Test icon contrast against every theme

`web/scripts/icons.test.mjs` (picked up by `vitest run`):
- reads the stop colours out of `logo.svg` and `logo-dark.svg`
- for each theme in `web/themes/sources/` with its overrides, resolves `background` per mode with `effectiveVars()`
- checks every light stop against every light background, and every dark stop against every dark background, at ≥ 3:1 with `wcagContrast`
- checks that `favicon.svg`'s dark rule uses exactly the dark variant's colours

3:1 is the WCAG minimum for meaningful graphics (1.4.11). The 4.5:1 text minimum used for syntax colours doesn't apply to an icon.

## Risks / Trade-offs

- **[Risk]** A future Inkscape export changes the stop colours or structure. → The script fails loudly on unknown stops, and the test fails on low contrast. Both point to the variant table.
- **[Risk]** The header sits on `bg-background/80` with a backdrop blur, so the real backdrop can differ slightly from `background`. → The 3.5:1 target leaves a margin over 3:1. Page content scrolling under a translucent header is a brief, partial effect.
- **[Trade-off]** The tab icon follows the OS, not the app, so it can disagree with the app's mode. That's unavoidable for favicons and is spelled out in the spec.
