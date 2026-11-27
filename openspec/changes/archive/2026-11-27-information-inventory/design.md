# Design

## Context

- `ifcmapping/dependencies.py` parses every query with `ifcquery.parse(query, schema)` and walks the syntax tree into graph nodes: conditions split at the top-level `and`, values read, class-only nodes and containment. `GET /api/dependencies` serves it, and the web tab (`features/dependencies/`) lays it out with `layout.ts` and draws it with React Flow.
- Query paths are `ast.Path(name, pset)`: `pset is None` means a direct attribute. `PredefinedType` is special: an `enum` literal is a schema value, and a `string` literal means USERDEFINED plus `ObjectType`/`ElementType`. `Pset.Prop` reads property sets and quantity sets alike, so the syntax can't tell them apart.
- The schema's property-set templates are already loaded for completions (`extractors/ifcq/completion.py`: `_templates(schema)`, `template_psets(schema, class)`). IFC4 has 513 standard sets, and their quantities carry a template type (`Q_AREA`, `Q_LENGTH`…) that `_template_type` turns into `area`, `length` and so on.
- IFCQuery returns quantities in SI units, so the unit of each kind is fixed: length m, area m², volume m³, weight kg, count no unit, time s.
- The Mappings filter (`filterText`, `statusFilter`), parameter statuses and `revealParameter` live in `useUi`. The graph tab is lazily loaded, mounted on first visit, and fetches under `['dependencies', version, schema]`.
- In the shipped mapping: 3 classes, 14 `PredefinedType` values (2 enum, 12 text), 1 attribute, 2 property-set names (`PTMU_Licenciamento` custom on two classes, `Pset_BuildingCommon` standard), and 1 quantity set (`Qto_SpaceBaseQuantities`, 2 quantities).

## Goals / Non-Goals

**Goals:**
- One analysis of the mapping feeds both views, so the inventory and the graph never disagree.
- Every judgment (category, standard or custom, quantity kind) comes from the schema or the syntax, never from naming guesses.
- The inventory reads like a requirements document: by class, then category, then set, then item, with counts and values.

**Non-Goals:**
- Findings such as identical queries, `FIRST` assumptions, concentration, or suggested standard equivalents. These belong to the next change (mapping insights), which will consume this inventory.
- Anything that needs a model: coverage, and whether a custom set holds quantities.
- Exporting the inventory (CSV or Markdown). It's easy to add once the data model has settled.
- Checking that a standard set applies to the class it's used on (for example `Pset_SpaceCommon` on IfcBuilding). The data to do it is there, so it's a candidate for insights.

## Decisions

### 1. One path classifier, used by both endpoints

A new `classify(path, ifc_class, schema) -> PathInfo` in `ifcmapping/dependencies.py`:

```
PathInfo { category: "type" | "attribute" | "property" | "quantity",
           set: str | None, set_standard: bool | None,
           in_standard: bool | None,        // the name is in its standard set's template
           quantity_kind: str | None }      // length, area, volume, weight, count, time
```

The rules, in order:

1. `pset is None` and the name is `PredefinedType`: type.
2. `pset is None` otherwise: attribute.
3. The set's name has a template in the schema: the set is standard. The item is a quantity when its template type is a quantity kind, and a property otherwise. When the template doesn't define the name, `in_standard` is false and the item is a property, unless the set's template is a quantity template (`QTO_*` template type), in which case it's a quantity.
4. Otherwise: property, `set_standard` false.

Standard sets are looked up across *all* templates of the schema (a set of names built once per schema with `lru_cache`), not only those applicable to the class. That way, a standard set used on an unusual class is still recognised as standard.

### 2. Inventory model and endpoint

`inventory(parameters, schema) -> Inventory`, built in the same walk as the graph. It visits every path: in each entity's condition (comparison, `in`, `exists`, inside `not` and `or`), in projections, and in every statement, `let` included.

```
Inventory {
  classes: [{
    ifc_class,
    parameters: [id],                     // every parameter selecting this class
    contains: [ifc_class],                // containment targets
    items: [{
      id,                                 // "<class>|<pset or ''>|<name>"
      category, set, set_standard, in_standard, quantity_kind, name,
      usages: [{ parameter, role: "filter" | "read", node }],   // node = graph node id
      values: [{ text, negated, parameters: [id] }]             // filters only
    }]
  }]
}
```

- **Value texts** reuse the canonical printers: `= "AREALOTE"`, `= GFA`, `>= 0`, `exists`. An `in (a, b)` contributes `= a` and `= b`. A comparison under any `not` has `negated: true` and is shown as `not = true`. For `PredefinedType`, the value's literal kind gives standard (`enum`) or user-defined (`string`), which the client shows as a badge.
- **Usage node:** each usage points at the graph node id the path appears in. That's how "Show in graph" finds the nodes for an item.
- **The endpoint:** `GET /api/inventory` returns it with the mapping `version`. Summary counts are computed in the client over the *shown* parameters, so they follow the filter without a second request.

### 3. Graph nodes gain category and section

`DependencyNode` gains `section` (`"type"`, `"attribute"`, `"set:<name>"`, `"combined"`, or `"class"`), `set_standard`, `categories` (the set of categories the node's condition touches), and `short_label` (the label without `<set>.` when the node is in a set's section). Short labels are printed by the same printer with a flag to leave out the set, not by removing text from the label. A condition's section is the section shared by all its paths, or `combined` when they differ. The layout groups a box's rows by section, in a fixed order (Types, Attributes, standard sets, custom sets, Combined), then by barycentre within the section. Each section header is drawn as a small label row inside the box.

### 4. One tab, two views, shared filters

- **Tab and views:** the tab's value becomes `requirements`, labelled "Information requirements". It holds a view switcher (a `ToggleGroup`: Inventory | Graph) and the category toggles (Types, Attributes, Properties, Quantities).
- **State in `useUi`:** the view, the hidden categories and a `graphFocus` request token, all session-only. The parameter filter stays in `useUi` as before.
- **Mounting:** both views stay mounted once visited (hidden with CSS), so the graph keeps its zoom and selection.
- **Lazy loading:** the whole tab (inventory and graph) stays one lazy chunk.
- **"Show in graph":** sets `view = 'graph'` and a `graphFocus = { nodes: [...], token }` request. The graph turns that into a selection of several nodes. The selection model becomes "a set of node ids", and clicking one node is the one-element case.

### 5. Inventory view

A scrollable column at the tab's full width (it's dense text, so it doesn't need the graph's canvas):

```
 [Inventory | Graph]   Types  Attributes  Properties  Quantities        filter: AISU03 x
 3 classes . 14 types (2 standard, 12 user-defined) . 1 attribute . 2 property sets (1 standard, 1 custom), 8 properties . 1 quantity set, 2 quantities
 v IfcSpace                                         34 parameters
     Types   PredefinedType  14 values
        AREALOTE  user-defined   5 params      GFA  standard  1 param   ...
     Properties . PTMU_Licenciamento  custom set (may also hold quantities)
        Uso             filter      12 params   values: = "HABITACAO" (3) . = "COMERCIO" (2) ...   [Show in graph]
     Quantities . Qto_SpaceBaseQuantities  standard
        GrossFloorArea  read  area . m2   27 params                                            [Show in graph]
 > IfcBuilding ...
```

Each item row expands to its parameters (id, label, the conditions or reads, and an "open in Mappings" button that uses `revealParameter`). Built from shadcn `Collapsible`, `Badge` and `Button`, with theme tokens only.

## Risks / Trade-offs

- **[Risk]** Templates differ between schemas (IFC2X3 versus IFC4), so whether a set counts as standard depends on the selected schema. → That's correct behaviour, since the mapping is checked against that schema. The query key includes the schema, so switching it rebuilds the inventory.
- **[Trade-off]** A custom set's data is always counted as properties, even when the model stores quantities there. → The note says so plainly. Model coverage can refine it later.
- **[Risk]** Section rows make class boxes taller. → Shortened labels offset the width, and category toggles shrink the graph when needed.
- **[Risk]** Changing the graph's selection from one id to a set of ids touches tested code. → The layout functions stay pure. The selection logic moves to a small pure helper with its own tests.
