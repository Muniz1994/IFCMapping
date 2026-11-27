# Tasks

## 1. Dependency extraction (Python)

- [x] 1.1 Add `ifcmapping/dependencies.py` with the canonical label printer for paths, literals and conditions (`=`, `!=`, `<`…, `~=`, `in (...)`, `exists(...)`, `not (...)`, `or`), as in design.md decision 1. Verify: unit tests in `tests/test_dependencies.py` pin the label of each construct, and `PredefinedType=GFA` and `PredefinedType = GFA` print identically.
- [x] 1.2 Add `dependency_graph(parameters, schema)`: split at the top-level `and`; condition, value and class nodes per class; contains links; `let` variable labels merged per parameter–node pair; `error` for parse or schema failures; nothing for empty queries. Verify: `tests/test_dependencies.py` covers every scenario in this change's spec (AISU001, `COUNT(IfcDoor)`, shared GrossFloorArea, `and`, `not` versus not negated, `or`, containment AISU010, AISU033's `aimp`/`as`/`aimp, as`, a syntax error), plus all 45 queries in `mapping.json` parsing with no error.

## 2. API

- [x] 2.1 Add the `DependencyGraph` response models to `ifcmapping/api/models.py` and `GET /api/dependencies` (current mapping, session schema, `version`). Verify: a new test in `tests/test_api_mapping.py` checks the shape and that `version` and links change after a parameter's query is edited through the API.
- [x] 2.2 Regenerate the web API types with `npm run gen:api`. Verify: `web/src/api/schema.d.ts` contains `DependencyGraph`, and `npx tsc -b` passes.

## 3. Graph tab (web)

- [x] 3.1 Add `@xyflow/react` to `web/package.json`. Verify: `npm install` succeeds and `npm run build` passes.
- [x] 3.2 Add `web/src/features/dependencies/layout.ts` (pure): parameter column in mapping order; class boxes; barycentre ordering of rows and boxes, with a box before the boxes it contains; hiding nodes and boxes with no shown parameter. Verify: `layout.test.ts` checks the row order for a small graph, contained-after-container ordering, hiding under a filter, and deterministic output.
- [x] 3.3 Add `DependenciesTab.tsx` with React Flow: parameter nodes (id, label, status icon, error marker with tooltip), class box group nodes, condition/value/class nodes, links with variable labels, "contains" links between boxes, pan/zoom/fit-view controls, and every colour from theme tokens. Fetch with React Query under `['dependencies', state.version]`. Verify: `npx tsc -b` and `npm run lint` pass.
- [x] 3.4 Selection highlight and dimming (parameter, condition/value/class node, background clears), "Open in Mappings" through `revealParameter`, and the Mappings filter applied, with an active-filter indicator and a clear button. Verify: covered by the browser checks in 4.2.
- [x] 3.5 In `App.tsx`, add the "Dependencies graph" tab between Mappings and Results & form, loaded lazily, at full width and height. Verify: after `npm run build`, the graph code is in its own chunk, and the other tabs keep their layout.

## 4. Build and checks

- [x] 4.1 Run `npm run lint`, `npm test`, `npm run build` and `.venv/Scripts/python -m pytest`, then commit `web/dist`. Verify: all pass.
- [x] 4.2 Run the app and check every scenario in this change's spec in a browser with the real mapping: tab position; grouping; AISU001; the shared GrossFloorArea; `and`/`not`; containment; AISU033's labels; selection and clearing; opening a parameter; filtering; a query broken in the Mappings tab showing the error marker and the graph updating after an edit; fit view; light and dark mode on two themes. Verify: each scenario behaves as written, confirmed with screenshots.
