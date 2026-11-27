# Tasks

## 1. Path classification and inventory (Python)

- [x] 1.1 Add `classify(path, ifc_class, schema)` to `ifcmapping/dependencies.py` with a cached per-schema index of standard set names and their template types (design.md decision 1). Verify: `tests/test_dependencies.py` covers `PredefinedType` → type, `Elevation` → attribute, `Qto_SpaceBaseQuantities.GrossFloorArea` → standard quantity of kind area, `Pset_BuildingCommon.OccupancyType` → standard property, `PTMU_Licenciamento.Uso` → custom property, `Qto_SpaceBaseQuantities.GrossArea` → `in_standard` false, and `Pset_SpaceCommon` used on IfcBuilding still counting as standard.
- [x] 1.2 Add `inventory(parameters, schema)`: classes with parameters and containment targets; items from every path (filters inside `not`/`or`/`in`, projections, `let` statements); usages with role and graph node id; value domains (`in` expanded, `negated` under `not`, enum versus string for `PredefinedType`). Verify: tests cover each scenario in `specs/information-requirements/spec.md` that the server decides (AISU001, `COUNT(IfcDoor)`, `not (Demolicao = true)`, the `Uso` code list with `in`, `Elevation >= 0` / `< 0`, GrossFloorArea's 27 parameters), plus the shipped mapping giving 3 classes, 14 type values (2 enum, 12 text), 1 attribute, 2 property sets and 1 quantity set with 2 quantities.
- [x] 1.3 Add `section`, `set_standard`, `categories` and `short_label` to graph nodes (design.md decision 3). Verify: tests check AISU001's nodes (Types section, `Qto_SpaceBaseQuantities` section with short label `-> GrossFloorArea`), a `PTMU_Licenciamento.Uso` condition (short label `Uso = "HABITACAO"`), and an `or` across sections going to `combined`.

## 2. API

- [x] 2.1 Add the inventory response models and `GET /api/inventory`, and the new node fields to `GET /api/dependencies`. Verify: tests in `tests/test_api_mapping.py` check both shapes, and that the inventory changes after a query edit and after switching the schema.
- [x] 2.2 Regenerate the API types (`npm run gen:api`) and export the new types from `web/src/api/client.ts`. Verify: `npx tsc -b` passes.

## 3. Tab, views and filters (web)

- [x] 3.1 Rename the tab to "Information requirements" (value `requirements`), add the Inventory/Graph view switcher and the category toggles, and add `view`, hidden categories and `graphFocus` to `useUi`. Keep both views mounted once visited, in the same lazy chunk. Verify: `npx tsc -b` passes, `ui.test.ts` covers the new store fields, and the browser checks in 4.2.
- [x] 3.2 Graph: group box rows by section in the fixed order, with section header rows (standard/custom badge) and short labels; hide nodes whose categories are all hidden; make the selection a set of node ids and accept `graphFocus`. Verify: `layout.test.ts` covers section order and grouping, and category hiding; a pure selection-helper test covers a single node, a parameter, and a multi-node focus.
- [x] 3.3 Inventory view in `web/src/features/requirements/`: summary counts over the shown parameters; classes, then categories, then sets, then items; badges (standard / user-defined / custom / not in standard set); quantity kind and unit; role and counts ("5 of 27" when filtered); value domain chips with counts; expandable parameter lists with open-in-Mappings; "Show in graph". Verify: a pure `summary.ts` with tests (counts for the shipped mapping and under a filter), `npm run lint` and `npx tsc -b` pass.

## 4. Build and checks

- [x] 4.1 Run `npm run lint`, `npm test`, `npm run build` and `.venv/Scripts/python -m pytest`, then commit, including `web/dist`. Verify: all pass, and `git status` is clean.
- [x] 4.2 Run the app and check every scenario in both spec deltas of this change in a browser with the real mapping:
  - the tab name and position, and switching views while keeping the graph's zoom;
  - the summary numbers, AISU001's items, and the standard/user-defined and standard/custom badges;
  - the GrossFloorArea kind and unit, the `Uso` and `Elevation` value domains, and opening a parameter in Mappings;
  - the category toggles in both views, the `AISU03` filter ("5 of 27"), and "Show in graph" on `Uso`;
  - the graph sections and short labels, and a query edit adding `Pset_SpaceCommon.IsExternal`;
  - light and dark mode on two themes.

  Verify: each scenario behaves as written, confirmed with screenshots.
