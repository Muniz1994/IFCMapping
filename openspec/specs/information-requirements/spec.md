# information-requirements Specification

## Purpose

Gives the user a strategic picture of the information the mapping requires from IFC models: which classes, predefined types, attributes, properties and quantities it uses, whether they are standard or custom, what values they are compared against, and how many parameters depend on each.

## Requirements

### Requirement: Information requirements tab
The app SHALL have an "Information requirements" tab placed after the Mappings tab and before the Results & form tab. The tab SHALL offer two views, Inventory and Graph, with Inventory shown first. Switching views SHALL keep the Graph view's zoom and selection. The tab SHALL work without a loaded model.

#### Scenario: Open the tab
- **WHEN** the user opens the Information requirements tab
- **THEN** the Inventory view is shown, and the user can switch to the Graph view and back

### Requirement: Inventory grouped by class and category
The Inventory view SHALL list the IFC data the mapping's queries use, grouped by IFC class and, within a class, by category: Types (`PredefinedType` values), Attributes (other direct attributes), Properties (grouped by property set) and Quantities (grouped by quantity set). A class whose queries use none of its data SHALL still be listed.

#### Scenario: AISU001's data
- **GIVEN** AISU001's query is `FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)`
- **WHEN** the Inventory view is shown
- **THEN** under IfcSpace, Types lists `AREALOTE` and Quantities lists `GrossFloorArea` in `Qto_SpaceBaseQuantities`, each including AISU001 among its parameters

#### Scenario: Class without data
- **GIVEN** a query is `COUNT(IfcDoor)`
- **WHEN** the Inventory view is shown
- **THEN** IfcDoor is listed as a class with that parameter and no data under it

### Requirement: Every path is listed
Every path a query uses SHALL appear in the inventory under its class and category, whether the query reads it or tests it in a filter, including inside `not`, `or` and `in`.

#### Scenario: Data inside combined conditions
- **GIVEN** a query filters `IfcBuilding[not (PTMU_Licenciamento.Demolicao = true)]`
- **WHEN** the Inventory view is shown
- **THEN** under IfcBuilding, Properties lists `Demolicao` in `PTMU_Licenciamento`

### Requirement: Standard and user-defined types
Each `PredefinedType` value SHALL be marked standard when the query uses a schema enumeration value (for example `GFA`), or user-defined when it uses a text value (for example `"AREALOTE"`), which the model must provide as USERDEFINED with that ObjectType.

#### Scenario: Both kinds on IfcSpace
- **GIVEN** queries use `PredefinedType = GFA` and `PredefinedType = "AREALOTE"` on IfcSpace
- **WHEN** the Inventory view is shown
- **THEN** `GFA` is marked standard and `AREALOTE` is marked user-defined

### Requirement: Standard and custom sets
Each property set and quantity set SHALL be marked standard when the IFC schema defines a template with its name, or custom otherwise.

#### Scenario: Standard set
- **WHEN** a query reads `Qto_SpaceBaseQuantities.GrossFloorArea`
- **THEN** `Qto_SpaceBaseQuantities` is marked standard

#### Scenario: Custom set
- **WHEN** a query filters on `PTMU_Licenciamento.Uso`
- **THEN** `PTMU_Licenciamento` is marked custom

### Requirement: Properties and quantities in sets
Data in a standard set SHALL be listed under Quantities when the set's template defines it as a quantity, and under Properties otherwise. Data in a custom set SHALL be listed under Properties, with a note that a custom set may also hold quantities.

#### Scenario: Standard quantity
- **WHEN** a query reads `Qto_SpaceBaseQuantities.GrossFloorArea` on IfcSpace
- **THEN** `GrossFloorArea` is listed under Quantities of IfcSpace

#### Scenario: Custom set data
- **WHEN** a query reads `PTMU_Licenciamento.AlturaEdificacao` on IfcBuilding
- **THEN** `AlturaEdificacao` is listed under Properties of IfcBuilding, in `PTMU_Licenciamento` with the custom-set note

### Requirement: Names outside the standard set
A property or quantity used in a standard set that the set's template does not define SHALL be flagged as not part of the standard set.

#### Scenario: Unknown name in a standard set
- **WHEN** a query reads `Qto_SpaceBaseQuantities.GrossArea`
- **THEN** `GrossArea` is flagged as not part of the standard `Qto_SpaceBaseQuantities` set

### Requirement: Quantity kind and unit
Each quantity from a standard set SHALL show its kind (length, area, volume, weight, count or time) and the unit queries return it in (m, m², m³, kg, a count, or s).

#### Scenario: Area
- **WHEN** `GrossFloorArea` of `Qto_SpaceBaseQuantities` is listed
- **THEN** it shows the kind area and the unit m²

### Requirement: Usage of each item
Each inventory item SHALL show how many parameters use it, and whether it is used as a filter, as a value read, or both. Expanding an item SHALL list those parameters with their id, label and the conditions or reads involved, and each parameter SHALL open in the Mappings tab.

#### Scenario: Most used quantity
- **GIVEN** 27 parameters read `Qto_SpaceBaseQuantities.GrossFloorArea`
- **WHEN** the Inventory view is shown
- **THEN** `GrossFloorArea` shows 27 parameters and the role "read"

#### Scenario: Open a parameter from the inventory
- **WHEN** the user expands `GrossFloorArea` and opens AISU001
- **THEN** the Mappings tab is shown with AISU001 in view

### Requirement: Value domains
Each type, attribute or property used in filters SHALL list the distinct values and comparisons the queries use with it, each with the number of parameters using it. Values from `in (...)` lists SHALL be listed individually. Comparisons under `not` SHALL be shown as negated.

#### Scenario: Code list of a property
- **GIVEN** queries compare `PTMU_Licenciamento.Uso` with `"HABITACAO"`, `"COMERCIO"` and others, including `in ("COMERCIO", "SERVICOS", "INDUSTRIA")`
- **WHEN** the user looks at `Uso` in the inventory
- **THEN** each distinct value is listed once, with how many parameters use it

#### Scenario: Numeric comparisons
- **GIVEN** queries filter `IfcBuildingStorey[Elevation >= 0]` and `IfcBuildingStorey[Elevation < 0]`
- **WHEN** the user looks at `Elevation` in the inventory
- **THEN** it lists `>= 0` and `< 0`

### Requirement: Inventory summary
The Inventory view SHALL show at the top the number of classes, predefined type values (standard and user-defined), attributes, property sets (standard and custom) and the properties in them, and quantity sets and the quantities in them, for the parameters shown.

#### Scenario: Summary of the shipped mapping
- **WHEN** the Inventory view is shown for the shipped mapping with no filter
- **THEN** the summary shows 3 classes, 14 predefined type values (2 standard, 12 user-defined), 1 attribute, 2 property sets (1 standard, 1 custom), and 1 quantity set with 2 quantities

### Requirement: Category filter
The tab SHALL let the user show or hide each category (Types, Attributes, Properties, Quantities) in both views. In the Graph view, a node SHALL be hidden when every category it uses is hidden. The choice SHALL apply to both views at once.

#### Scenario: Only quantities
- **WHEN** the user hides Types, Attributes and Properties
- **THEN** the Inventory view lists only quantity sets and their quantities, and the Graph view shows only value nodes of quantities and the parameters linked to them

### Requirement: Parameter filter applies
The Mappings tab's text and status filter SHALL decide which parameters the Inventory view counts and lists. An item that no shown parameter uses SHALL be hidden, and an item's count SHALL show the total when a filter hides some of its parameters.

#### Scenario: Filtered inventory
- **GIVEN** the text filter is `AISU03`
- **WHEN** the user opens the Inventory view
- **THEN** only data used by parameters matching `AISU03` is listed, and `GrossFloorArea` shows that 5 of its 27 parameters are shown

### Requirement: Show an item in the graph
Each inventory item SHALL offer to show it in the Graph view, which switches to the Graph view and highlights the nodes that use the item and the parameters linked to them.

#### Scenario: Show a property in the graph
- **WHEN** the user chooses "Show in graph" on `PTMU_Licenciamento.Uso`
- **THEN** the Graph view is shown with every condition on `Uso` and the parameters linked to them highlighted, and the rest dimmed

### Requirement: Inventory follows the mapping
The Inventory view SHALL reflect the mapping's current queries and the selected IFC schema, including edits, accepted assistant proposals, added or deleted parameters, and an opened mapping file.

#### Scenario: New property used
- **WHEN** the user changes a query in the Mappings tab to filter on `Pset_SpaceCommon.IsExternal = true`
- **THEN** the Inventory view lists `IsExternal` in the standard property set `Pset_SpaceCommon` under IfcSpace
