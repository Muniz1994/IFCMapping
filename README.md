# IFCMapping

Fill form parameters (e.g. the INE *Edificação e Demolição* XML form) from an IFC model, using [IFCQuery](https://github.com/Muniz1994/IFCQuery) queries. Includes a query editor with live validation and autocompletion, and an optional AI assistant that proposes queries.

## Setup

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
```

## Run

```powershell
.venv\Scripts\python app.py
```

Then open http://localhost:8080 in your browser. Stop the app with **Ctrl+C**. Use another port with `--port 8081`.

If you activate the virtual environment first (`.venv\Scripts\Activate.ps1`), `python app.py` is enough.

The app is for one person on this computer. It has no login, so it only accepts connections from this computer. Your work stays in the running app until you stop it, so reloading the page keeps unsaved edits, the loaded model and the assistant conversation. **Save** writes `mapping.json`.

Choose the look with the palette button in the header: a theme, and light, dark or system mode. Your browser remembers the choice.

## Assistant (optional)

The assistant panel needs an Anthropic API key. Put it in a `.env` file in the project folder (copy `.env.example` if `.env` doesn't exist):

```ini
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_WORKSPACE_ID=wrkspc_...    # only if the key is not scoped to a workspace
IFCMAPPING_MODEL=claude-opus-5-5     # or claude-sonnet-5-5 (cheaper)
IFCMAPPING_EFFORT=medium             # low, medium or high
```

If the assistant reports *"This API key is not scoped to a workspace"*, set `ANTHROPIC_WORKSPACE_ID` (Claude Console → Settings → Workspaces), or use an API key created inside a workspace.

Restart the app after editing `.env`. `.env` is not committed to git.

Variables set in the terminal take precedence over `.env`, e.g. `$env:ANTHROPIC_API_KEY = "sk-ant-..."` before `python app.py`.

## Tests

```powershell
.venv\Scripts\python -m pytest
```

## Developing the UI

The interface is a React app in `web/` (TypeScript, Vite, Tailwind CSS, shadcn/ui). Running the app doesn't need Node: the built interface in `web/dist` is committed. Changing the interface needs [Node.js](https://nodejs.org/) 22 or newer.

```powershell
cd web
npm install
```

While developing, run the API and the Vite dev server side by side, then open http://localhost:5173 (it reloads as you edit and forwards `/api` to the API on port 8080):

```powershell
.venv\Scripts\python -m ifcmapping.api --reload     # in the project folder
npm run dev                                          # in web/
```

Other commands, in `web/`:

| Command | What it does |
|---|---|
| `npm run gen:api` | Regenerate `src/api/schema.d.ts` from the Python API after changing its routes or models |
| `npm run themes` | Rebuild `src/themes/generated/` from `themes/` (see below) |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | Type-check |
| `npm run lint` | Lint (oxlint) |
| `npm run build` | Build `web/dist`, which `python app.py` serves |

Run `npm run build` before committing interface changes, so `web/dist` matches the source.

### Themes

The themes come from [tweakcn](https://tweakcn.com). To add one:

1. Save its registry JSON (`https://tweakcn.com/r/themes/<id>.json`) as `web/themes/sources/<id>.json`.
2. Install its fonts, e.g. `npm install @fontsource-variable/inter`. `npm run themes` names any that are missing.
3. Run `npm run themes`. It fails when a text colour (query syntax, status, value) is below 4.5:1 contrast. Fix that by setting the colour in `web/themes/overrides/<id>.json`, under `"light"` or `"dark"`. The app's own colours and their defaults are listed in `web/themes/app-tokens.json`.

Classic (`classic.json`) is the default.
