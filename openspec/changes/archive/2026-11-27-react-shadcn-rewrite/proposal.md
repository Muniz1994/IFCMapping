# Proposal

## Why

The NiceGUI/Quasar UI limits how the app can look and be themed. Quasar has its own styling system, so it can't use shadcn components or the shadcn-compatible themes that tweakcn produces. Its page model also discards the loaded IFC model, the assistant conversation and unsaved edits on every browser refresh, because each page load builds a new `MappingPage`. The domain layer (`mapping.py`, `forms/`, `extractors/`, `assistant/`) has no UI dependencies, so the UI can be replaced on its own.

## What Changes

- **BREAKING (for developers)**: Delete the NiceGUI UI (`ifcmapping/ui/`, including the Vue/CodeMirror wrapper and its `editor/` bundle) and remove `nicegui` from `requirements.txt`. This is a single big-bang rewrite with no period where both UIs run.
- Add a FastAPI JSON API (`ifcmapping/api/`) over the existing domain classes. It holds one global, in-memory, single-user session: the mapping, the opened model, the schema and the assistant conversation. That state now survives a browser refresh.
- Add a React + Vite + TypeScript + Tailwind v4 + shadcn/ui frontend (`web/`) that keeps the features of the current UI. Those features are the Mappings tab, the Results & form tab, the IDS tab, the assistant panel, and dialogs for parameters, models, mappings and templates.
- Port the query editor to CodeMirror 6 in React. It reuses the current tokenizer, completion behaviour and lint wiring, with linting and completion answered by the API.
- Stream assistant replies to the browser as typed events (text, tool activity, proposals, completion). The user can stop a reply mid-stream.
- Add theming: a curated set of tweakcn themes, scoped by `data-theme`, that the user picks in the header. The app adds a light/dark/system mode, remembers both choices in the browser, and bundles fonts so it works offline. A "Classic" theme reproduces today's palette and is the default. A build step generates the theme CSS from tweakcn registry JSON and checks the contrast of the editor and status colours.
- `python app.py` still launches the app on http://localhost:8080. The built frontend (`web/dist/`) is committed so users don't need Node. Only frontend development needs it.

## Capabilities

### New Capabilities

The project has no specs yet. These capabilities record the behaviour the current UI already has, which the rewrite must keep, plus the new theming and session behaviour.

- `parameter-mapping`: the parameter list and its filtering and progress, adding/editing/deleting parameters, notes, saving/downloading/opening mappings, loading form templates, and keeping the session across reloads.
- `query-editing`: the query editor (highlighting, schema- and model-aware diagnostics, completion, run shortcut), live per-parameter values, and choosing the IFC schema.
- `model-loading`: loading an IFC model, matching the schema to the model, and re-checking and re-evaluating queries afterwards.
- `form-export`: running all queries, the results table, decimal places, and previewing and downloading the filled form.
- `ids-export`: generating, previewing and downloading an IDS from the queries, with optional property data types filled from the model.
- `query-assistant`: the assistant panel: streamed replies, tool activity, query proposals accepted or rejected in the chat or on the parameter, starting a new conversation, stopping a reply, and token usage.
- `ui-theming`: choosing a theme and light/dark/system mode, remembering them, and having the editor and status colours follow the theme with readable contrast.

### Modified Capabilities

None. No specs exist yet.

## Impact

- **Removed**: `ifcmapping/ui/` (app.py, param_card.py, chat.py, query_editor.py/.js, theme.py, editor/), `nicegui` dependency, `.nicegui/` gitignore entry.
- **Added**: `ifcmapping/api/` (FastAPI routes, session, SSE chat stream, uploads); `web/` (Vite React app, shadcn components, themes, theme build script, committed `dist/`).
- **Changed**: `app.py` (serve the API plus static `web/dist` with uvicorn), `requirements.txt` (+ `fastapi`, `uvicorn`, `python-multipart`; − `nicegui`), `README.md` (run and develop instructions, Node only for frontend work), `.gitignore` (`web/node_modules`).
- **Unchanged**: `ifcmapping/mapping.py`, `forms/`, `extractors/`, `assistant/` (at most small changes so they can be called from async routes), and the existing Python tests. `mapping.json` and the `queries.json` legacy formats are unchanged.
- **Tooling**: Node + npm become a requirement for frontend development, not for running the app.
