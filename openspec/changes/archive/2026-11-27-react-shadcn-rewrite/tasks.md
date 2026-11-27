# Tasks

## 1. API foundation: session and mapping

- [x] 1.1 Add `fastapi`, `uvicorn` and `python-multipart` to `requirements.txt`, plus `httpx` for `TestClient`. Verify with `.venv\Scripts\pip install -r requirements.txt` and `python -c "import fastapi, uvicorn, multipart, httpx"`.
- [x] 1.2 Create `ifcmapping/api/session.py` with the `Session` from design D1. Template, `mapping.json` and `queries.json` paths are injectable so tests use `tmp_path`. Move `initial_mapping` here from `ui/app.py`. Add a lock around mapping mutations and a `version` that increments on each change. Verify `tests/test_api_session.py` covers the three startup branches: `mapping.json`, legacy `queries.json`, template only.
- [x] 1.3 Create `ifcmapping/api/app.py` with `create_app(session)`. Add `GET /api/state`, `POST`/`PATCH`/`DELETE /api/parameters`, `POST /api/mapping/save`, `GET /api/mapping/download`, `POST /api/mapping/open` and `POST /api/template`. Verify `tests/test_api_mapping.py` (TestClient) covers the parameter-mapping scenarios: empty or duplicate id rejected, edit, delete, dirty and version, save writes the file, download, flat queries file with unknown ids, invalid file, and template merge count and unreadable template.
- [x] 1.4 Add `ifcmapping/api/__main__.py` that loads `.env` like `app.py`, then runs uvicorn on `127.0.0.1:8080` with `--port` and `--reload` flags. Serve `web/dist` at `/` with fallback to `index.html`, or a plain message when `dist` is missing. Verify `python -m ifcmapping.api` answers `GET /api/state` and shows the message at `/`.

## 2. API: model, editor, results and IDS

- [x] 2.1 Add `POST /api/model` (multipart upload, opened in the threadpool) and `PUT /api/schema` (re-warm completion templates). Model upload switches the schema to match the model and reports that it changed, and a failed load keeps the previous model. Add `GET /api/reference`. Verify tests that upload `build_model()` from `tests/conftest.py` written to `tmp_path`: object count, schema switch when IFC2X3 was selected, invalid file keeps the previous model.
- [x] 2.2 Add `POST /api/check`, `/api/complete`, `/api/evaluate` and `/api/evaluate-batch`. Batch returns the value, status and highest diagnostic severity for every parameter. Evaluating without a model returns 409. Verify tests: diagnostic shape `{from,to,severity,message}`, completion after `IfcSpace -> ` includes `Qto_SpaceBaseQuantities`, evaluate returns a row, batch covers all parameters, 409 without a model.
- [x] 2.3 Add `POST /api/run-all` (decimals, stores `last_rows`), `GET /api/form/preview` and `GET /api/form/download` (file name from `form.output_name`, 409 before any run). Verify tests: 2-decimal rounding, filled/empty/error counts, filled XML contains the value, 409 before a run.
- [x] 2.4 Add `POST /api/ids` (title and data-types text, returns XML and warnings; query errors and malformed data-type lines return 4xx with a described message), `GET /api/ids/data-types` (from the model, limited to properties the queries mention) and `GET /api/ids/download`. Verify tests for each ids-export scenario.

## 3. API: assistant streaming

- [x] 3.1 In `ifcmapping/assistant/agent.py`, run `run_tool` through `asyncio.to_thread` (design D3). Verify `tests/test_assistant.py` still passes.
- [x] 3.2 Create `ifcmapping/api/chat.py`:
  - `POST /api/chat` as an SSE stream emitting `text`, `tool`, `proposal`, `error` and `done` events. Tool labels and short args come from the current `ui/chat.py`.
  - Forward proposals thread-safely and append every event to `chat_log`.
  - Cancel the assistant task when the client disconnects.
  - `GET /api/chat`, `POST /api/chat/reset` (409 while busy) and `POST /api/proposals/{pid}/resolve`.

  Verify tests with `Assistant.send` stubbed to fire callbacks: event order, accept sets the query and bumps the version, reject leaves the query, busy reset gives 409, an `AssistantError` becomes an `error` event, and the log replays after the stream ends.

## 4. Frontend scaffold

- [x] 4.1 Create `web/` with Vite, React and TypeScript, Tailwind v4 and `shadcn init`. Add the shadcn components the design uses: button, card, badge, tabs, dialog, alert-dialog, dropdown-menu, select, input, textarea, toggle-group, table, tooltip, resizable, scroll-area, sonner, collapsible, progress, separator. Gitignore `web/node_modules`. Verify `npm run build` and `npx tsc --noEmit` pass.
- [x] 4.2 Add the Vite dev proxy `/api` → `127.0.0.1:8080`, a `gen:api` script (openapi-typescript from the FastAPI schema into `web/src/api/schema.d.ts`), a typed fetch client and a TanStack Query provider. Verify `npm run gen:api` produces the types, typecheck passes, and the dev page shows data from `/api/state`.
- [x] 4.3 Set up Vitest with an `npm test` script. Verify it runs a placeholder test.
- [x] 4.4 Add a "Developing the UI" section to `README.md` covering `npm install`, `npm run dev` with `python -m ifcmapping.api --reload`, `gen:api`, `themes`, and `npm run build` before committing. Verify each command runs as written.

## 5. Theming

- [x] 5.1 Add `web/src/themes/base.css`: the shared `@theme inline` block, `--success`/`--warning` defaults for each mode, and `--syntax-*` defaults mapped to `--chart-1..5`, `--primary` and `--muted-foreground`. Add `web/themes/sources/classic.json` in tweakcn registry format, converted from the `ui/theme.py` palette, with a new light variant. Verify the page renders Classic in light and dark.
- [x] 5.2 Write `web/scripts/build-themes.mjs` (`npm run themes`). It reads `sources/` and `overrides/`, checks required keys, writes scoped `generated/<id>.css`, `themes.json` (name, swatches, fonts) and lazy `fonts.ts` using `@fontsource`, and fails when a syntax or status colour is below 4.5:1 WCAG against `--card`/`--background` in either mode (using `culori`). Verify Vitest tests for selector scoping, override merging, missing-key errors and contrast failure, and that `npm run themes` passes for Classic.
- [x] 5.3 Ask the user which tweakcn themes to ship. Add their registry JSON to `sources/` and add overrides until the contrast check passes. Verify `npm run themes` passes for every theme.
- [x] 5.4 Add the pre-paint inline script to `index.html`, plus a theme provider: theme and mode, a System listener on `matchMedia`, `localStorage` wrapped in try/catch, and font loading. Add the header theme picker with swatches and a Light/Dark/System toggle. Verify by hand: the theme changes live, a reload keeps it without a flash, an OS switch updates System mode, and a private window with storage blocked falls back to Classic.

## 6. App shell and Mappings tab

- [x] 6.1 Build the layout:
  - Header: brand, form/template/parameter-count label, model chip, schema select, Save that shows unsaved state, overflow menu, assistant toggle.
  - Body: a `ResizablePanelGroup` with a collapsible assistant panel, and Tabs (Mappings, Results & form, IDS).

  Verify it renders live data from `/api/state` and that the startup notice is shown.
- [x] 6.2 Port the query editor to `web/src/features/editor/QueryEditor.tsx` (design D4):
  - the stream language, with highlighting through `--syntax-*`
  - the theme through `var(--…)`
  - completion with `VALID_FOR`, `OPENS_COMPLETION` and `retrigger`
  - lint that drops stale results
  - the debounced, blur and Mod-Enter change emit
  - external value sync without echoes
  - compartments for readonly and the dark flag

  Verify Vitest tests for token kinds on the spec's sample query and for the completion-trigger regexes. Check by hand that a property set completion re-opens the list.
- [x] 6.3 Build the parameter card:
  - id badge, title, status icon with tooltip
  - live value with per-parameter sequence numbers
  - notes toggle and debounced notes edit
  - menu: Run now, Ask the assistant, Edit details, Delete

  Verify the query-editing scenarios by hand against a model written from `tests/conftest.build_model`.
- [x] 6.4 Build the Mappings list: text and status filter (put the matching function in `lib/` with Vitest tests), progress summary, Add/Edit dialogs that keep the dialog open and show the error on an invalid id, delete confirmation, and reveal-and-scroll. Verify the Vitest filter tests and the add/edit/delete scenarios by hand.
- [x] 6.5 Wire the header menu: Save, Download mapping, Open mapping or queries file, Load form template, and the Query language reference dialog, with sonner notices. Verify the parameter-mapping file scenarios by hand, including that a reload keeps unsaved edits.
- [x] 6.6 Build the model load dialog: upload progress via XHR, then an "Opening…" state. On success, show a notice with the object count and a notice when the schema changes, then run `evaluate-batch` and `forceLinting`. Prompt to load where a model is needed. Verify the model-loading scenarios by hand, including that the page stays usable while a large file loads.
- [x] 6.7 Add staleness handling: refetch `/api/state` when the window regains focus, and show a toast offering to reload when the version doesn't match. Verify by hand with two tabs.

## 7. Results & form and IDS tabs

- [x] 7.1 Build the Results & form tab: Run all queries, decimal places (0–6), results table with status icons, summary counts, and filled form preview (shiki XML) and download shown only after a run. Verify the form-export scenarios by hand.
- [x] 7.2 Build the IDS tab: title (default `INE - Edificação e Demolição`), data-types textarea, Generate, Fill data types from model, a warnings list, and XML preview and download. Verify the ids-export scenarios by hand.

## 8. Assistant panel

- [x] 8.1 Write the SSE client: a `fetch` stream reader that parses typed events across chunk boundaries, with an `AbortController` for stop. Verify Vitest tests that feed chunked input, including events split mid-line.
- [x] 8.2 Build the panel:
  - introduction, user and assistant messages, streamed Markdown, tool lines with error tooltips, error messages
  - Enter and Shift+Enter, busy state and a Stop button
  - New conversation, model and usage line, auto-scroll
  - replay from `GET /api/chat` on load

  Verify the query-assistant scenarios by hand with a real API key, plus the no-credentials message without one.
- [x] 8.3 Build proposals: a card in the reply (id, preview, query, Accept/Reject/Show) and a card on the parameter (explanation, preview, query, Accept/Reject). Resolve through the API, show "Accepted"/"Rejected" in the reply, and wire "Ask the assistant" to pre-fill the input. Verify the proposal scenarios by hand, including accepting on the parameter and the state after a reload.

## 9. Cutover

- [x] 9.1 Run `npm run build` and commit `web/dist/`. Point `app.py` at the new server (same `.env` handling). Add a pytest check that `web/dist/index.html` exists. Verify `python app.py` serves the full app at http://localhost:8080 with `web/node_modules` absent.
- [x] 9.2 Delete `ifcmapping/ui/`, remove `nicegui` from `requirements.txt` and `.nicegui/` from `.gitignore`, and update the README's Run section. Verify `.venv\Scripts\python -m pytest` passes and a search for `nicegui` finds no matches in code.
- [x] 9.3 Parity walkthrough. Check every scenario in the seven specs by hand against the new app, in Classic light and dark and one other theme. Record any gaps and fix them before finishing. Verify all scenarios pass.

## Workflow follow-up

- Archive the change once implementation is reviewed, so the seven capabilities become the project's first main specs.
