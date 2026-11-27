# Tasks

## 1. Remembered open state

- [x] 1.1 Move the try/catch `read`/`write` helpers from `web/src/features/theme/theme.ts` into `web/src/lib/storage.ts`, and use them from `theme.ts`. Verify: `npm test` and `npm run build` in `web/` pass, and the theme and mode are still remembered after a reload.
- [x] 1.2 In `web/src/state/ui.ts`, initialise `assistantOpen` from `ifcm-assistant` (`open` → true, anything else or unavailable → false), and write `open`/`closed` whenever it changes, including through `askAssistant`. Verify: a new `web/src/state/ui.test.ts` covers the default (closed), a stored `open`, the write on toggle and on `askAssistant`, and a `localStorage` that throws.

## 2. Collapsible panel that stays mounted

- [x] 2.1 In `web/src/App.tsx`, always render the assistant handle and `ResizablePanel`. Make the panel `collapsible` with `collapsedSize={0}`, `defaultSize` 460 or 0 from the initial store value, and a `panelRef`. Verify: with no stored value the app opens with the main content at full width and no visible divider.
- [x] 2.2 Sync store and panel both ways: an effect calls `resize(width)` (460, then the last width dragged to) or `collapse()` when `assistantOpen` differs from `isCollapsed()`, and `onResize` sets `assistantOpen` only when the collapsed state differs from it. Verify by hand: the header button opens and closes the panel, `aria-pressed` follows, and dragging the handle to the edge closes it and updates the button.
- [x] 2.3 While collapsed, set `inert` on the panel's content and hide the handle. Verify by hand: with the panel hidden, Tab never focuses anything in the assistant, and there is no draggable divider at the right edge.

## 3. Panel contents survive closing

- [x] 3.1 In `web/src/features/assistant/AssistantPanel.tsx`, initialise the seen draft token to `0` so a pending draft is applied on first render, and keep focusing the input in the next animation frame. In `web/src/features/mappings/ParamCard.tsx`, call `askAssistant` from the menu's close-auto-focus handler, so a menu that is still closing can't take the focus back. Verify: with the panel hidden, "Ask the assistant" on a parameter opens it with the request pre-filled, focused and not sent.
- [x] 3.2 Check the remaining "Closing the panel keeps its contents" scenarios by hand: unsent text is still in the input after close and reopen; a long reply keeps growing while hidden and Stop works after reopening; a width dragged wider is kept on reopen.

## 4. Build and checks

- [x] 4.1 Rebuild the web interface and commit `web/dist`. Verify: `npm run lint`, `npm test` and `npm run build` in `web/` pass, and `.venv/Scripts/python -m pytest` passes (including `tests/test_web_build.py`).
- [x] 4.2 Run the app (`python app.py`) and walk through every scenario in `specs/query-assistant/spec.md` of this change, including reloading with the panel left open and left closed. Verify: each scenario behaves as written.
