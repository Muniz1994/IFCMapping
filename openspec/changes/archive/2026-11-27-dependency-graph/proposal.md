# Proposal

## Why

A parameter's query says what IFC data it needs, but only as text, one parameter at a time. The mapping has 45 queries that share the same conditions and values: 27 read `Qto_SpaceBaseQuantities.GrossFloorArea`, and 5 depend on `IfcSpace[PredefinedType = "AREALOTE"]`. There is no way to see at a glance what a parameter depends on, or which parameters depend on a given piece of IFC data. A graph shows both.

## What Changes

- A new **Dependencies graph** tab between Mappings and Results & form.
- It shows every parameter on one side, and on the other each IFC condition and value its query uses, grouped in a box per IFC class. For example, AISU001 `FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)` links to `PredefinedType = "AREALOTE"` and `-> Qto_SpaceBaseQuantities.GrossFloorArea` in the IfcSpace box.
- Each condition joined by `and` is its own node. `not` stays part of the node's text. An `or` group stays one node, since splitting it would change its meaning. Identical conditions and values, on the same class, share one node.
- Containment (`IfcBuilding[...] > IfcBuildingStorey[...]`) shows as a "contains" link between the class boxes.
- In a query with `let` variables, each link is labelled with the variable it belongs to (for example `aimp` and `as` in AISU033).
- Selecting a parameter highlights its dependencies and dims the rest. Selecting a condition or value highlights every parameter that uses it. From a parameter, the user can jump to it in the Mappings tab.
- Parameter nodes show the parameter's current status (ok, empty, warning, error), and the Mappings tab's text and status filter also apply to the graph.
- A parameter whose query can't be parsed is shown with an error marker and no links. Empty queries are shown without links.
- The graph follows the mapping as it changes (edits, accepted assistant proposals, opened mappings) and follows the theme and light/dark mode.
- Out of scope: checking the loaded model for each dependency (coverage). The graph shows the mapping's structure and works without a model.

## Capabilities

### New Capabilities

- `dependency-graph`: the Dependencies graph tab. What the graph shows for each kind of query construct, how selection and filtering work, and how it stays current with the mapping.

### Modified Capabilities

_None._ The tab follows the theme under the existing `ui-theming` requirements, and no existing requirement changes.

## Impact

- **Python:** a new module that turns each parameter's query into dependency nodes and links, using `ifcquery.parse` and its syntax tree, and a new `GET /api/dependencies` endpoint with response models in `ifcmapping/api/models.py`. Tests are in `tests/`.
- **Web:** a new `features/dependencies/` tab, wiring in `App.tsx`, and regenerated API types (`npm run gen:api`).
- **New dependency:** `@xyflow/react` for drawing the graph, bundled so the app still works offline. The layout is a small function in the app, not a separate library (see design.md). The tab's code loads only when the tab is first opened.
- `web/dist` is rebuilt and committed.
- The mapping file format doesn't change.
