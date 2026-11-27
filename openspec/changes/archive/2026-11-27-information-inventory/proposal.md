# Proposal

## Why

The app fills forms from IFC models, but a complete mapping is also a statement of what information the models must contain. Today that statement is scattered over 45 queries, and the Dependencies graph shows it condition by condition. That isn't enough to see the overall picture: which property sets and quantities the mapping relies on, which are standard and which are custom, how many predefined types it expects, what values those properties are compared against, and how many parameters depend on each. This change adds that strategic view: an inventory of the mapping's information requirements. It is the first step of a planned series, with mapping insights and model coverage to follow.

## What Changes

- **BREAKING (UI):** the "Dependencies graph" tab becomes the **Information requirements** tab, in the same position. It has two views: **Inventory** (new, the default) and **Graph** (the existing dependency graph).
- **Inventory view:** every piece of IFC data the mapping needs, grouped by IFC class, then by category:
  - **Class:** each IFC class the queries select, and containment between classes.
  - **Types:** `PredefinedType` values, each marked standard (a schema enumeration value, such as `GFA`) or user-defined (a text value, which needs USERDEFINED plus `ObjectType`).
  - **Attributes:** direct attributes such as `Elevation` or `Name`.
  - **Properties:** grouped by property set. Each set is marked standard (an IFC `Pset_` template) or custom. A property not defined in its standard set is flagged.
  - **Quantities:** grouped by quantity set, with each quantity's kind (length, area, volume and so on) and the unit queries return it in (m, m², m³…).
  - **For each item:** how many parameters use it, whether as a filter, a value read or both, the values and comparisons used with it (its value domain, for example the 10 `PTMU_Licenciamento.Uso` codes), and the list of parameters, each of which can be opened in Mappings.
- **Summary at the top:** counts of classes, predefined types (standard and user-defined), attributes, property sets (standard and custom) and their properties, and quantity sets and their quantities.
- **Graph view:** inside each class box, nodes are grouped into the same category sections (Types, Attributes, one section per property set, one per quantity set). Inside a set's section, labels drop the set name, so `PTMU_Licenciamento.Uso = "HABITACAO"` shows as `Uso = "HABITACAO"` under PTMU_Licenciamento.
- **Category filter:** Types, Attributes, Properties and Quantities can be shown or hidden, in both views. The Mappings text and status filter keeps applying to both views.
- **From the inventory to the graph:** "Show in graph" on an inventory item switches to the Graph view with that item's nodes and parameters highlighted.
- **Out of scope:** findings and improvement suggestions (the next change), checking a loaded model (a later change), and exporting the inventory.

## Capabilities

### New Capabilities

- `information-requirements`: the Information requirements tab, its view switcher and category filter, and the Inventory view (categories, standard versus custom, value domains, usage, summary, navigation).

### Modified Capabilities

- `dependency-graph`: the graph moves from its own tab into the Graph view of the Information requirements tab. Its nodes are grouped in category sections inside each class box, with shortened labels inside set sections, and the category filter applies to it.

## Impact

- **Python:** `ifcmapping/dependencies.py` grows into the shared analysis:
  - it classifies each path by category, and sets as standard or custom, using the schema's property-set templates (already loaded for completions);
  - it adds category, set and short labels to graph nodes;
  - it builds the inventory.
- **API:** a new `GET /api/inventory` endpoint, and new fields in `GET /api/dependencies`. Tests in `tests/`.
- **Web:** the tab is renamed and gets a view switcher. The new code is in `features/requirements/` (inventory view, summary, category filter), with the graph's sections and filtering added in `features/dependencies/`. The API types are regenerated, and `web/dist` is rebuilt.
- **No new dependencies.** The mapping file format doesn't change.
