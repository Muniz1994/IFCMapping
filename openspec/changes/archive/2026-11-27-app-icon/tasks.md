# Tasks

## 1. Icon files

- [x] 1.1 Add `web/scripts/build-icons.mjs` and an `icons` script in `web/package.json` (`node scripts/build-icons.mjs`). The script cleans `web/public/icon.svg` (no XML declaration, comments, `sodipodi:namedview`, `inkscape:`/`sodipodi:` attributes or namespaces, millimetre size) and writes `logo.svg`, `logo-dark.svg` and `favicon.svg` (with its `prefers-color-scheme: dark` rule) using the stop table in design.md. It fails if an expected stop colour is missing. Verify: `npm run icons` writes the three files. Each opens in a browser with the same shapes as `icon.svg` and has no `inkscape`/`sodipodi` text, and running it again produces identical files.
- [x] 1.2 Add `web/scripts/icons.test.mjs`: every stop in `logo.svg` has ≥ 3:1 contrast against every theme's light `background`, and every stop in `logo-dark.svg` against every theme's dark `background` (using `effectiveVars` with the theme's overrides). `favicon.svg`'s dark rule uses exactly the dark variant's colours. Verify: `npm test` passes, and temporarily swapping in an original dark stop (for example `#02386f`) in `logo-dark.svg` makes it fail.

## 2. Use the icon

- [x] 2.1 In `web/index.html`, replace the emoji favicon with `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`. Verify: after `npm run build`, `web/dist/favicon.svg` exists, and the running app's tab shows the icon.
- [x] 2.2 In `web/src/features/header/Header.tsx`, replace the `BoxIcon` and the "IFCMapping" text with `logo.svg` (`dark:hidden`) and `logo-dark.svg` (`hidden dark:block`), both `alt="IFCMapping"` at `size-6`. Keep the "No model" button's `BoxIcon`. Verify: `npm run lint` and `npx tsc -b` pass, and the header shows only the icon before the form line.

## 3. Build and checks

- [x] 3.1 Rebuild and commit `web/dist`. Verify: `npm run lint`, `npm test` and `npm run build` in `web/` pass, and `.venv/Scripts/python -m pytest` passes.
- [x] 3.2 Run the app and check every scenario in this change's spec in a browser: the header in light and dark mode on several themes (the light logo in light mode, the dark logo in dark mode, including dark mode on a light OS); the accessible name "IFCMapping" announced once; the tab icon, including with the OS or browser set to dark. Verify: each scenario behaves as written, confirmed with screenshots.
