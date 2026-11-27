# Design

## Context

See proposal.md for motivation; the behaviour to keep is in the specs.

Current state that shapes the approach:

- `ifcmapping/ui/` (about 1,070 lines of Python and JS) is the only code that imports NiceGUI. No test imports it. The tests cover `mapping`, `assistant` and the query language.
- The domain layer is already shaped like an API:
  - `MappingSet` handles editing and serialisation.
  - The `Extractor` protocol provides `open`, `check`, `complete`, `evaluate`, `describe`, plus `build_ids`/`search` on `IfcQueryExtractor`.
  - `Diagnostic`, `CompletionResult` and `Row` have `to_dict()` methods in CodeMirror-ready shapes.
  - `FormAdapter` provides `parameters` and `fill`.
  - `Assistant.send(text, on_text, on_tool)` reports through callbacks, and proposals go through `Workspace.on_proposal`.
- The query editor is already plain CodeMirror 6 ([query_editor.js](../../../ifcmapping/ui/query_editor.js)). Only its Vue wrapper and the event protocol between browser and Python are NiceGUI-specific.
- NiceGUI builds a new `MappingPage`, and so a new state, on every page load. The startup logic that picks `mapping.json`, the template or `queries.json` lives in `ui/app.py:initial_mapping`.
- The repo already commits built JS (`ifcmapping/ui/editor/dist/index.js`) so that running the app doesn't require Node.
- The app is single-user and local, with no authentication.

## Goals / Non-Goals

**Goals:**
- Keep the spec'd behaviour with a React + shadcn UI. Session state survives browser reloads.
- Keep the domain modules and their tests essentially unchanged.
- `pip install -r requirements.txt` + `python app.py` still runs everything without Node.
- Theming from tweakcn registry JSON, applied at runtime, with contrast enforced at build time.

**Non-Goals:**
- Multiple users, authentication, remote hosting, or persistence beyond `mapping.json`.
- Running the NiceGUI and React UIs side by side.
- Letting users import arbitrary tweakcn themes at runtime (option C from the exploration).
- Live sync between two open browser tabs.
- New features beyond the specs, except theming.

## Decisions

### D1. FastAPI app with one module-level session

`ifcmapping/api/` holds a FastAPI app with a single `Session` object created at startup:

```
Session
  mapping: MappingSet         dirty: bool          version: int (bumped on every change)
  form, template bytes + name extractor (schema)   source: IfcSource | None
  decimals                    last_rows: list[Row] (latest run, for form preview/download)
  workspace: Workspace        assistant: Assistant
  chat_log: list[event]       proposals: dict[proposal_id, Proposal + state]
```

`initial_mapping` moves from `ui/app.py` into the session module unchanged.

- Ruled out: per-browser sessions keyed by cookie. That only matters for multiple users, which is a non-goal.

### D2. The server owns all state; the client caches it with TanStack Query

The browser never holds the authoritative mapping. Every edit is a request, and query cache invalidation keeps the views current. The assistant's tools therefore always see the latest mapping.

- Ruled out: the client owns the mapping and sends a snapshot with each chat message. The assistant would act on stale data, and two copies would drift.

Endpoint outline (all under `/api`):

| Area | Endpoints |
|---|---|
| State | `GET /state` returns the mapping, dirty, version, form/template name, schema, schema choices, model info and decimals |
| Parameters | `POST /parameters`, `PATCH /parameters/{id}` (query, label, unit, notes), `DELETE /parameters/{id}` |
| Mapping files | `POST /mapping/save`, `GET /mapping/download`, `POST /mapping/open` (upload), `POST /template` (upload) |
| Model / schema | `POST /model` (upload), `PUT /schema`, `GET /reference` |
| Editor | `POST /check`, `POST /complete`, `POST /evaluate` (one param), `POST /evaluate-batch` (values + diagnostics for all params) |
| Results | `POST /run-all` (sets `last_rows`), `GET /form/preview`, `GET /form/download` |
| IDS | `POST /ids` (title, data types; returns xml + warnings), `GET /ids/data-types`, `GET /ids/download` |
| Assistant | `POST /chat` (SSE stream), `POST /chat/reset`, `GET /chat` (log for reload), `POST /proposals/{pid}/resolve` |

CPU-bound routes (check, complete, evaluate, run-all, ids, model open) are sync `def` handlers, so FastAPI runs them in its threadpool and the event loop stays free. NiceGUI's `run.io_bound` does the same job today.

### D3. Assistant streaming over SSE, with a server-side display log

`POST /chat` returns `text/event-stream` with these typed events:

- `text {delta}`
- `tool {name, label, args_short, is_error, detail}`
- `proposal {pid, param_id, query, explanation, preview}`
- `error {message}`
- `done {usage, model}`

The client reads the stream with `fetch` and a `ReadableStream` reader. `EventSource` can't POST.

**Stop.** The client aborts the fetch. The server notices the disconnect and cancels the task that runs `Assistant.send`. `send` already drops an unfinished turn on any `BaseException`, including cancellation.

**Reload.** Each event is also appended to `session.chat_log`, grouped by turn. `GET /chat` replays the log, so the conversation and proposal states survive a reload. `Assistant.messages` stays the API history only.

**Proposals.** The `on_proposal` callback assigns a `pid`, stores the proposal and emits a `proposal` event. Resolving one sets the query (if accepted), marks it accepted or rejected in the log, and bumps `version`.

**Tool calls off the event loop.** One small change to `assistant/agent.py`: run `run_tool` through `asyncio.to_thread`, so a slow `check_query` on a big model doesn't block lint requests. `on_proposal` then fires from a worker thread, so the API layer forwards it to the stream's queue with `loop.call_soon_threadsafe`.

- Ruled out: a WebSocket. It's bidirectional, which isn't needed, and needs more connection handling. SSE over a POST fits a request–response chat with streaming.

### D4. Editor: a thin custom React wrapper around CodeMirror 6

A `QueryEditor` component creates an `EditorView` in a ref and ports these parts of `query_editor.js` almost as they are:

- the stream language and token rules
- the completion source (`VALID_FOR`, `OPENS_COMPLETION`, `retrigger`)
- the lint source, which drops stale results
- the debounced change emit (300 ms, plus on blur and on Mod-Enter)
- the external value sync that ignores echoes

The Vue `request`/`resolve` pair is replaced by `fetch` to `/check` and `/complete` with an `AbortController` per call. The lint result also feeds the parameter's status, as `on_diagnostics` does today.

- Ruled out: `@uiw/react-codemirror`. Its value-prop model fights the echo suppression and the async lint/completion lifecycle. The existing code already drives `EditorView` directly.

### D5. Live values and bulk re-checks

- **Per edit:** `PATCH /parameters/{id}` stores the query, then `POST /evaluate`. A per-parameter sequence number drops out-of-order responses, replacing the `_evaluation` counter.
- **After a model load or schema change:** one `POST /evaluate-batch` returns values and diagnostic severities for every parameter. All statuses and values update from that one call. Editors call `forceLinting` to redraw their inline markers.
- This avoids 45 parallel request pairs and keeps status correct even for parameters hidden by a filter.

### D6. Frontend stack and structure

- **Libraries:** Vite, React, TypeScript, Tailwind v4, shadcn/ui, TanStack Query, sonner, lucide-react, react-markdown, and shiki for highlighting the XML previews.
- **UI state:** filters, panel open state and the chat stream buffer live in a small React context or store. Server state lives only in Query.
- **Layout:** header, then a `ResizablePanelGroup` with the main content (Tabs: Mappings, Results & form, IDS) and a collapsible assistant panel.
- **Types:** generated from FastAPI's OpenAPI schema with `openapi-typescript` (`npm run gen:api`) into `web/src/api/schema.d.ts`, with a typed fetch client on top.
- **Code layout:**
  - `web/src/features/{mappings,results,ids,assistant,editor,theme}/`
  - `web/src/components/ui/` for shadcn components
  - `web/src/lib/` for shared helpers
- **Uploads** use `XMLHttpRequest` for upload progress, since `fetch` has none. The upload shows a progress bar, then an indeterminate "Opening…" state while the server parses the model.

### D7. Serving, dev workflow and build output

- **Runtime:** `app.py` loads `.env` as today, then runs uvicorn on `127.0.0.1:8080`. The API is mounted at `/api`, and `web/dist` is served at `/` with fallback to `index.html`.
- **Binding:** the server binds only to localhost, because there is no authentication.
- **Development:** `npm run dev` runs Vite on 5173 and proxies `/api` to 8080. `python app.py --reload` restarts the API on code changes.
- **Build output:** `web/dist/` is committed, following the existing `editor/dist` precedent. `web/node_modules` is gitignored.
- **Missing build:** a pytest check fails if `web/dist/index.html` is missing. If `dist` is missing at runtime, the server answers `/` with a clear message.

### D8. Theming pipeline

```
web/themes/sources/<id>.json     tweakcn registry items (cssVars.theme/light/dark)
web/themes/overrides/<id>.json   optional --syntax-*/--success/--warning per mode
        |  npm run themes  (web/scripts/build-themes.mjs)
        v
web/src/themes/generated/<id>.css   :root[data-theme="<id>"] {...}  :root[data-theme="<id>"].dark {...}
web/src/themes/generated/themes.json  [{id, name, swatches, fonts}]
web/src/themes/generated/fonts.ts     id -> () => import("@fontsource/...")   (lazy per theme)
```

**Shared block.** One `@theme inline` block maps shadcn variables to Tailwind and is shared by every theme.

**App tokens.** The app adds its own tokens in `web/src/themes/base.css`:
- `--success` and `--warning`, with defaults for each mode.
- `--syntax-type|keyword|function|string|number|atom|namespace|property|operator|comment`. By default these map to `--chart-1..5`, `--primary` and `--muted-foreground`. Overrides replace them per theme and mode.

**Contrast check.** The build script resolves each theme's syntax and status colours against `--card` and `--background` in both modes. It computes the WCAG contrast ratio (oklch→sRGB via `culori`) and exits non-zero below 4.5:1. That makes the readable-contrast requirement a build failure rather than a review comment.

**Applying the theme.**
- An inline script in `index.html` reads `localStorage` (inside try/catch) and sets `data-theme` and `.dark` before first paint.
- The picker sets the same attributes and loads the theme's fonts.
- System mode listens to `matchMedia('(prefers-color-scheme: dark)')`.

**Editor.** The CodeMirror theme uses only `var(--…)` values: background `--card`, border `--border`, focus `--ring`, tooltips `--popover`, font `--font-mono`, radius `--radius`, syntax via `--syntax-*`. Changing theme or mode then needs no reconfiguration. The `dark` flag is reconfigured through a compartment when the mode changes.

**Classic.** A hand-written source in tweakcn registry format, converted from the [theme.py](../../../ifcmapping/ui/theme.py) palette. Its light variant is new.

- Ruled out: copying tweakcn CSS by hand into `index.css`. It's error-prone with several themes, and there's no contrast check.
- Ruled out: switching themes by swapping a stylesheet. Pre-paint application is harder, and font loading is the same either way.

### D9. Two tabs and staleness

There is no live sync between tabs. Query refetches `/state` when the window regains focus. If the user edits in a tab holding an older `version` than the server's, a toast offers to reload. Edits are still applied, last write wins.

## Risks / Trade-offs

- **The rewrite drops behaviour nobody wrote down.** The specs serve as a parity checklist. A final task walks through every scenario by hand against the new UI before `ui/` is deleted.
- **Committed `web/dist` drifts from `web/src`.** The README's development section says to run `npm run build` before committing. The pytest check catches a missing build but not a stale one. This trade-off is accepted to keep users Node-free.
- **Concurrent ifcopenshell reads from several threads.** Today's UI already evaluates in parallel worker threads. Same exposure, no change. If crashes appear, put one lock around `source.model` access in the session.
- **Large uploads read into memory** (`extractor.open` takes bytes). Same as today. Acceptable for a local tool. An `open(path)` variant can come later without changing any spec.
- **Assistant tool calls in a worker thread** touch `Workspace.mapping` while PATCH requests can also change it. A session-level lock serialises mapping mutations and tool reads.
- **tweakcn's registry format or Tailwind's variable conventions change.** Theme sources are vendored JSON files in the repo, and the build script validates required keys. Upstream changes only matter when a new theme is added.
- **Deriving syntax colours from chart colours gives poor contrast in some themes.** The build-time contrast check fails the theme until an override is added.
- **More tooling to maintain** (Node, Vite, TypeScript, shadcn). This is limited to `web/`. Users still need only Python.

## Migration Plan

1. Build `ifcmapping/api/` and `web/` on the `nicegui-app` branch (or a new branch from it) while `ui/` still exists, for reference only.
2. Switch `app.py` to the new server once the parity walkthrough passes.
3. Delete `ifcmapping/ui/`, remove `nicegui` from `requirements.txt` and `.nicegui/` from `.gitignore`, and update README.
4. `mapping.json` and `queries.json` formats are unchanged, so existing files keep working.
5. **Rollback:** revert the merge commit. Nothing has to be migrated back.

## Open Questions

- Which tweakcn themes besides Classic go in the first set. This doesn't affect the pipeline or the tasks. The user picks them when the themes task is done.
