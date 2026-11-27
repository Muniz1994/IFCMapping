# Design

## Context

- Queries are IFCQuery programs. `ifcquery.parse(text, schema=...)` returns a `Program` of `Let` / `ExprStatement` statements. Their expressions contain `Query` nodes (a `chain` of `Entity(ifc_class, condition)` plus an optional `projection` of `Path(name, pset)`), and conditions are `Comparison`, `InList`, `Exists`, `And`, `Or` and `Not` (`ifcquery/ast.py`). The web app has only a syntax highlighter (`features/editor/language.ts`), not a parser.
- The session holds the mapping (`session.mapping.parameters`), the current IFC schema (`session.extractor.schema`) and a `version` that changes with every mapping change. The client caches `State` under `STATE_KEY` and keeps `version` up to date after edits.
- API types are generated from the FastAPI OpenAPI schema (`npm run gen:api` → `web/src/api/schema.d.ts`).
- Tabs are in `App.tsx`, inside a centred `max-w-5xl` column. The Mappings filter lives in `useUi` (`filterText`, `statusFilter`), parameter status comes from `statusOf(query, severities[id])`, and `revealParameter(id)` switches to Mappings and scrolls to a parameter.
- Today's mapping: 45 parameters, 3 classes, 31 distinct conditions (`not (Demolicao = true)` and `Demolicao = true` are two) and 6 values, 4 queries with `let`, 4 with containment.

## Goals / Non-Goals

**Goals:**
- Dependencies come from the real parser, so the graph never disagrees with what a query means.
- A deterministic layout that reads left to right like the user's example, with few crossings, and no heavy layout dependency.
- The graph stays correct as the mapping changes, without its own bookkeeping.

**Non-Goals:**
- Checking the loaded model for each dependency (coverage). The design keeps room for it: nodes carry stable ids that a later endpoint could annotate.
- Editing queries from the graph. Opening a parameter jumps to the Mappings tab instead.
- Showing how `let` variables depend on each other. Links are labelled with the variable whose definition uses the condition directly.

## Decisions

### 1. Extract dependencies on the server from the syntax tree

A new pure module, `ifcmapping/dependencies.py`, exposes `dependency_graph(parameters, schema) -> DependencyGraph`. For each parameter with a non-empty query it parses with the session's schema and walks every statement:

- **`Query`:** each `Entity` in the chain contributes its class. Its condition is split at the top-level `And` into parts, and each part becomes a *condition* node of that class. `Or`, `Not`, and any `And` under them stay one part. The query's `projection` paths become *value* nodes of the last class in the chain. Consecutive entities give a *contains* link (class A to class B).
- **An entity with no condition, in a query with no projection on it** (for example `COUNT(IfcDoor)`) links the parameter to a *class* node, which the client draws as the box's header.
- **`Let`:** dependencies found inside its expression are labelled with the variable name. Dependencies in an `ExprStatement` are unlabelled. One parameter–node pair is a single link whose labels are the sorted set of variable names.
- **A parse or schema error** gives the parameter `error: <message>` and no links. An empty query gives neither.

Node identity is the class plus a *canonical label* printed from the syntax tree, not taken from the source text. So `PredefinedType=GFA` and `PredefinedType = GFA` are one node. The printer quotes names that need it, prints strings with double quotes, enumerations bare, booleans as `true`/`false`, `in (...)` lists in source order, `exists(P)`, `not (...)`, and `or` groups with ` or `. Value labels are `-> Pset.Prop` or `-> Attribute`. Node id: `<class>|<kind>|<label>`.

*Alternatives:* parsing in the browser would need a second IFCQuery parser in TypeScript that could disagree with the real one. Regex over the query text breaks on `let`, `not`, containment and quoting.

### 2. One endpoint, keyed by the mapping version

`GET /api/dependencies` returns:

```
DependencyGraph {
  version: int
  parameters: [{ id, error: str | null }]                  // mapping order
  groups:     [{ ifc_class }]
  nodes:      [{ id, ifc_class, kind: "class" | "condition" | "value", label }]
  links:      [{ parameter, node, variables: [str] }]
  contains:   [{ source: ifc_class, target: ifc_class }]
}
```

Labels, units and statuses are not repeated: the client already has them in `State`. The tab fetches with React Query under `['dependencies', state.version]`, so any mapping change (edits, accepted proposals, add, delete, open, schema switch) gives a new key and a fresh graph when the tab is shown. Computing it for 45 queries is a few milliseconds of parsing.

### 3. Render with React Flow, laid out by hand

`@xyflow/react` draws the graph: pan, zoom, fit view, custom React nodes and SVG edges. All colours come from theme tokens (`--card`, `--border`, `--primary`, `--muted-foreground`, and the status colours used by the Mappings tab), so every theme and mode applies. React Flow's stylesheet is imported once, and its few colour variables are mapped to the theme tokens.

The layout is a small pure function, `layoutGraph(graph, visibleParams) -> positioned nodes`, in `features/dependencies/layout.ts`:

```
 x=0                     x=COL
 [param 1]               +-- IfcBuilding ---------+
 [param 2]  ---------->  | [cond]  [cond]         |
 ...                     +------------------------+
                         +-- IfcBuildingStorey ---+
                         | [cond]                 |
                         +------------------------+
                         +-- IfcSpace ------------+
                         | [cond] ... [-> value]  |
                         +------------------------+
```

- Parameters form one column in mapping order, which users know from the Mappings tab.
- Each condition or value node gets the mean row of the parameters linked to it (barycentre). Rows inside a box are sorted by that, and boxes are sorted by their nodes' mean, with a box placed before the boxes it contains. This keeps most links short and close to horizontal.
- Boxes are stacked with fixed gaps. Rows have a fixed height, and box width follows the longest label.

React Flow's group nodes (`parentId`) give the class boxes, and "contains" links are drawn between box nodes with a label.

*Alternatives:* `elkjs` handles compound layered layouts well, but adds about 1.4 MB for a shape that is always two columns. `dagre` has weak compound-node support. Cytoscape draws on a canvas with fixed colours, which fits poorly with the theme tokens.

### 4. Selection, filter and navigation on the client

- **Selection** is local state in the tab. A selected parameter highlights itself, its links and their targets. A selected condition, value or class node highlights its links and their parameters. Everything else gets reduced opacity. Clicking the background clears it. While something is selected, only highlighted links keep their variable labels, since labels on dimmed links pile up where links converge.
- **Opening a parameter:** double-clicking a parameter node, or its "Open in Mappings" button, calls `revealParameter(id)`.
- **Filter:** parameters are shown when `matchesFilter(param, statusOf(...), filterText, statusFilter)` holds. Condition and value nodes, and boxes left empty, are hidden when no shown parameter links to them. When a filter is active, the tab's toolbar shows it with a button to clear it, since the filter's inputs are in the Mappings tab.
- **Use counts:** each condition or value shows how many parameters use it in the whole mapping. Its tooltip adds how many of those the filter shows.
- **Status** uses the same icon and colour mapping as `ParamCard` (factored into a shared helper if needed). A parameter with `error` from the endpoint shows the error marker with the message as a tooltip.

### 5. Full-size tab

The Dependencies graph tab content is taken out of the `max-w-5xl` column and given the main area's full width and remaining height, so React Flow has a real viewport. The other tabs keep their layout. The tab triggers stay in the same list, with the new one in second position.

## Risks / Trade-offs

- **[Risk]** Bundle size grows by React Flow (about 150 KB minified). → Load the tab lazily (`React.lazy`), so the graph code is only fetched when the tab is first opened. It's still bundled locally, so it works offline.
- **[Risk]** A canonical label printer that differs from how users write queries could look unfamiliar. → Print in the same style the reference and examples use (`Pset.Prop`, spaces around operators). Tests pin the labels for every construct in the spec.
- **[Trade-off]** 45 parameter rows plus about 36 condition rows make a tall graph. Fit view, filtering and selection dimming keep it readable. A denser view can come later if needed.
- **[Risk]** IFCQuery's syntax tree is a dependency's internal structure. → `ifcquery.ast` is its documented representation (also used by its IDS generator). Tests cover each construct, so an upgrade that changes it fails loudly.
