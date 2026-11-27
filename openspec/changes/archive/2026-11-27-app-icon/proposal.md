# Proposal

## Why

IFCMapping has its own icon now (`web/public/icon.svg`), but the header still shows a generic box icon next to the name in gradient text, and the browser tab shows a building emoji. The icon should identify the app on its own, in the header and the tab. Its brand colours are dark, so as drawn it is hard to see on every dark theme: the darker end of each gradient reaches only 1.6–2.1:1 against the dark backgrounds.

## What Changes

- The header shows the new icon in place of the box icon and the "IFCMapping" text. The icon keeps "IFCMapping" as its accessible name, and the page title stays "IFCMapping".
- In dark mode the header shows a lighter variant of the icon with the same shapes and hues, so it is readable on every theme's dark background. The app's light/dark choice decides which variant is shown, not the operating system's.
- The browser tab icon becomes the new icon. It switches to the lighter colours when the operating system is in dark mode, since a tab icon can't see the app's own mode.
- The supplied `web/public/icon.svg` stays as the source drawing. The shipped files are cleaned copies without editor metadata.
- A test checks every icon colour against every theme's background in the matching mode and fails below 3:1, so a new theme can't make the icon unreadable.
- The "No model" button keeps its box icon: it stands for an IFC model, not the app.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `ui-theming`: adds a requirement for the app icon. It is shown in the header without the app name, used as the browser tab icon, and readable in every theme in both light and dark mode.

## Impact

- `web/public/`: the new `logo.svg`, `logo-dark.svg` and `favicon.svg` next to the source `icon.svg`. Vite copies them into `web/dist/`, and the API serves them at the site root.
- `web/index.html`: the favicon link points to `/favicon.svg` instead of the inline emoji.
- `web/src/features/header/Header.tsx`: the brand block becomes the two logo images.
- A new test in `web/scripts/` for the icon contrast, using the existing theme helpers in `themes-lib.mjs`.
- `web/dist` is rebuilt and committed.
- No API, server or mapping-file changes. Works offline, because the icons are bundled files.
