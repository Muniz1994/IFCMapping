# Design

## Context

- `useUi.assistantOpen` (zustand, `web/src/state/ui.ts`) starts as `true`. The header button toggles it, and `askAssistant` sets it to `true` and bumps `chatDraft.token` in the same update.
- `App.tsx` renders `{assistantOpen && <ResizableHandle/><ResizablePanel id="assistant">…}`, so closing the panel **unmounts** `AssistantPanel`.
- `AssistantPanel` keeps the typed text, the local `streaming` flag and the reply's `AbortController` in component state and refs. The conversation itself lives on the server and in the react-query `CHAT_KEY` cache, so it survives an unmount. The other three are lost.
- The pre-fill from "Ask the assistant" is detected by comparing `draft.token` against `useState(draft.token)`. A panel that mounts *because of* `askAssistant` reads the already-bumped token as seen, so the input stays empty. This is the defect named in the proposal.
- The theme and mode choices are stored in `localStorage` under `ifcm-theme` / `ifcm-mode`, through `read`/`write` helpers in `web/src/features/theme/theme.ts` that swallow storage errors.
- `react-resizable-panels` v4 is installed. Its `Panel` supports `collapsible`/`collapsedSize` and an imperative handle (`usePanelRef` → `collapse()`, `expand()`, `isCollapsed()`), and `expand()` restores the size from before the collapse.

## Goals / Non-Goals

**Goals:**
- Keep `AssistantPanel` mounted for the whole visit, so its local state survives a close and reopen with no extra bookkeeping. This also removes the pre-fill defect.
- Keep one source of truth for "is the panel open" (`useUi.assistantOpen`) that the header, `askAssistant` and the resizable layout all follow.

**Non-Goals:**
- Remembering the panel's width across visits. The width is kept only during a visit; persisting it would be a separate, layout-persistence feature.
- An activity badge on the header button, or a keyboard shortcut. Both are possible follow-ups and don't affect this design.
- Changing how the server holds the conversation.

## Decisions

### 1. Collapse the panel instead of unmounting it

Make the assistant `ResizablePanel` `collapsible` with `collapsedSize={0}`, always render it and its handle, and drive it from the store. An effect in `App` calls `panelRef.collapse()` or `resize(width)` when `assistantOpen` changes, and the panel's resize callback writes back to the store when the user collapses or expands it some other way (for example by dragging the handle to the edge). The header button therefore always shows the real state.

The initial `defaultSize` is `0` when the stored state is closed. A panel that starts collapsed has no earlier size for `expand()` to restore, so opening uses `resize(width)` instead. `width` starts at 460px and follows every non-collapsed size the resize callback reports, which also keeps a dragged width on reopen.

*Alternatives considered:*
- **Keep unmounting, and lift the text, streaming flag and abort controller out of the component** into the store or a module. This works, but every future piece of panel state would have to remember to live outside the panel, and the width is still lost on each close.
- **Keep it mounted and hide it with CSS** (`hidden` on the panel). Simple, but a resizable panel can't be removed from the group's layout by CSS alone without fighting the library's size bookkeeping.

### 2. Make the collapsed panel inert

When collapsed, the panel's content gets the `inert` attribute (and `aria-hidden` through it), so Tab, screen readers and find-in-page skip it. The handle is also hidden while collapsed, so the user can't grab a zero-width divider. Opening goes only through the header button or "Ask the assistant".

### 3. Fix the pre-fill independently of mounting

Even with the panel always mounted, the token comparison is fragile. Initialize the "seen" token to `0`, so the panel applies a pending draft on its first render too. Focus the input in a `requestAnimationFrame` *after* the panel is expanded: the `App` effect expands first, and the panel's existing focus effect runs on the next frame. Because `inert` is removed in the same render that expands the panel, the input can take focus.

"Ask the assistant" is a dropdown menu item. Opening a hidden panel narrows the parameter card, so the item slides out from under a still pointer. The menu, still closing, then reacts to the pointer leaving by focusing itself, and it takes the focus away from the input. The menu item therefore only records the request, and the menu's close-auto-focus handler calls `askAssistant` once the menu has closed.

### 4. Persist the open state like the theme

Add `ifcm-assistant` to `localStorage` with values `open` / `closed`, read once when the `useUi` store is created (default `closed`) and written whenever `assistantOpen` changes. Factor the existing try/catch `read`/`write` out of `theme.ts` into a small `web/src/lib/storage.ts` so both use the same "storage unavailable is fine" behaviour. There is no pre-paint script in `index.html` for this: the store is created before the first React render, so the panel is never drawn in the wrong state.

## Risks / Trade-offs

- **[Risk]** `collapse()`/`expand()` called before the group has measured itself does nothing. → Base the *initial* state on `defaultSize` (0 or 460), and use the imperative calls only for changes after mount.
- **[Risk]** The resize callback and the store effect could feed each other (store → collapse → callback → store). → The callback writes to the store only when the collapsed state differs from `assistantOpen`, and the effect acts only when they differ.
- **[Trade-off]** A hidden panel still receives streamed events and re-renders. The conversation is small, so this is negligible, and it's exactly what lets a reply keep growing while hidden.
- **[Risk]** `inert` isn't in older type definitions. → React 19 types accept `inert` as a boolean. If the project's types don't, set it through a ref.
