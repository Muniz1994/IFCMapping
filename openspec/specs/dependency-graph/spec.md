# dependency-graph Specification

## Purpose

Lets the user see, as a graph, which IFC conditions and values each parameter's query depends on, and which parameters depend on a given condition or value.

## Requirements

### Requirement: Dependencies graph tab
The app SHALL have a "Dependencies graph" tab placed after the Mappings tab and before the Results & form tab. It SHALL show a graph with one node per parameter and one node per IFC condition or value that the parameters' queries use. It SHALL work without a loaded model.

#### Scenario: Open the tab
- **WHEN** the user opens the Dependencies graph tab
- **THEN** every parameter of the mapping appears as a node showing its id and label, and every condition and value its queries use appears as a node

#### Scenario: No model loaded
- **GIVEN** no IFC model is loaded
- **WHEN** the user opens the Dependencies graph tab
- **THEN** the graph is shown in full

### Requirement: Conditions and values grouped by IFC class
Each condition and value node SHALL belong to the IFC class it applies to, and the nodes of one class SHALL be shown inside a box for that class. A filter condition SHALL be labelled with its comparison (for example `PredefinedType = "AREALOTE"`), and a value read by the query with an arrow and its path (for example `-> Qto_SpaceBaseQuantities.GrossFloorArea`). A parameter SHALL be linked to every condition and value its query uses.

#### Scenario: Single-lookup parameter
- **GIVEN** AISU001's query is `FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)`
- **WHEN** the graph is shown
- **THEN** AISU001 is linked to `PredefinedType = "AREALOTE"` and to `-> Qto_SpaceBaseQuantities.GrossFloorArea`, both inside the IfcSpace box

#### Scenario: Class used without conditions or values
- **GIVEN** a query is `COUNT(IfcDoor)`
- **WHEN** the graph is shown
- **THEN** its parameter is linked to the IfcDoor box itself

### Requirement: Shared conditions and values
A condition or value that several queries use on the same IFC class SHALL be a single node linked to each of those parameters. Two conditions are the same when their class, path, comparison and values are the same.

#### Scenario: Value used by many parameters
- **GIVEN** 27 parameters read `Qto_SpaceBaseQuantities.GrossFloorArea` of IfcSpace
- **WHEN** the graph is shown
- **THEN** there is one `-> Qto_SpaceBaseQuantities.GrossFloorArea` node in the IfcSpace box, linked to those 27 parameters

### Requirement: Combined and negated conditions
Conditions joined by `and` SHALL be separate nodes. A negated condition SHALL be its own node whose label includes `not`, distinct from the condition without `not`. A group of conditions joined by `or` SHALL be one node labelled with the whole group.

#### Scenario: Two conditions joined by and
- **GIVEN** a query filters `IfcSpace[PredefinedType = "FRACAO" and PTMU_Licenciamento.Uso = "HABITACAO"]`
- **WHEN** the graph is shown
- **THEN** its parameter is linked to a `PredefinedType = "FRACAO"` node and to a `PTMU_Licenciamento.Uso = "HABITACAO"` node

#### Scenario: Negated condition
- **GIVEN** AISU010 filters `IfcBuilding[not (PTMU_Licenciamento.Demolicao = true)]` and AISU010-A filters `IfcBuilding[PTMU_Licenciamento.Demolicao = true]`
- **WHEN** the graph is shown
- **THEN** AISU010 and AISU010-A are linked to two different nodes, and only AISU010's node label contains `not`

#### Scenario: Conditions joined by or
- **GIVEN** a query filters `IfcSpace[PredefinedType = GFA or PredefinedType = PARKING]`
- **WHEN** the graph is shown
- **THEN** its parameter is linked to one node labelled with the whole `or` group

### Requirement: Containment between classes
When a query selects elements contained in others (`A[...] > B[...]`), the graph SHALL show a "contains" link from class A's box to class B's box, and the parameter SHALL be linked to the conditions on both classes.

#### Scenario: Storeys of a building
- **GIVEN** AISU010's query is `COUNT(IfcBuilding[not (PTMU_Licenciamento.Demolicao = true)] > IfcBuildingStorey[Elevation >= 0])`
- **WHEN** the graph is shown
- **THEN** a "contains" link goes from the IfcBuilding box to the IfcBuildingStorey box, and AISU010 is linked to `not PTMU_Licenciamento.Demolicao = true` and to `Elevation >= 0`

### Requirement: Variables label their links
When a query defines variables with `let`, each link from the parameter to a condition or value used in a variable's definition SHALL be labelled with that variable's name. A condition or value used in more than one variable of the same query SHALL be linked once, labelled with all of those names.

#### Scenario: Ratio of two lookups
- **GIVEN** AISU033's query defines `aimp` from `IfcSpace[PredefinedType = "AREAIMPERMEAVEL"]` and `as` from `IfcSpace[PredefinedType = "AREALOTE"]`, both reading `Qto_SpaceBaseQuantities.GrossFloorArea`, and returns `aimp / as`
- **WHEN** the graph is shown
- **THEN** AISU033's link to `PredefinedType = "AREAIMPERMEAVEL"` is labelled `aimp`, its link to `PredefinedType = "AREALOTE"` is labelled `as`, and its link to `-> Qto_SpaceBaseQuantities.GrossFloorArea` is labelled `aimp, as`

### Requirement: Highlight on selection
Selecting a parameter node SHALL highlight it, its links and the nodes it is linked to, and dim the rest of the graph. Selecting a condition or value node SHALL do the same for every parameter linked to it. Selecting the empty background SHALL clear the highlight.

#### Scenario: Select a parameter
- **WHEN** the user selects AISU001
- **THEN** AISU001, `PredefinedType = "AREALOTE"`, `-> Qto_SpaceBaseQuantities.GrossFloorArea` and their links are highlighted, and all other nodes and links are dimmed

#### Scenario: Select a shared value
- **WHEN** the user selects `-> Qto_SpaceBaseQuantities.GrossFloorArea`
- **THEN** every parameter linked to it is highlighted

#### Scenario: Clear the selection
- **GIVEN** a node is selected
- **WHEN** the user clicks the empty background
- **THEN** no node is highlighted or dimmed

### Requirement: Open a parameter from the graph
The user SHALL be able to go from a parameter node to that parameter in the Mappings tab.

#### Scenario: Jump to the query
- **WHEN** the user opens AISU001 from its node in the graph
- **THEN** the Mappings tab is shown with AISU001 in view

### Requirement: Parameter status and filter
Each parameter node SHALL show the parameter's current status (ok, empty, warning or error) the same way the Mappings tab does. The Mappings tab's text filter and status filter SHALL also decide which parameter nodes the graph shows. A condition or value node that no shown parameter uses SHALL be hidden.

#### Scenario: Filter by text
- **GIVEN** the text filter is `AISU03`
- **WHEN** the user opens the Dependencies graph tab
- **THEN** only parameters matching `AISU03` are shown, with only the conditions and values they use

### Requirement: Queries without dependencies
A parameter with an empty query SHALL be shown with no links. A parameter whose query can't be parsed SHALL be shown with an error marker and no links, and the rest of the graph SHALL still be shown.

#### Scenario: Query with a syntax error
- **GIVEN** one parameter's query has a syntax error
- **WHEN** the graph is shown
- **THEN** that parameter's node has an error marker and no links, and every other parameter is shown with its links

### Requirement: Graph follows the mapping
The graph SHALL reflect the mapping's current queries, including edits in the Mappings tab, accepted assistant proposals, added or deleted parameters, and an opened mapping file.

#### Scenario: Query edited
- **GIVEN** the user changed AISU001's filter to `PredefinedType = "AREALOTE_DEMOLICAO"` in the Mappings tab
- **WHEN** the user opens the Dependencies graph tab
- **THEN** AISU001 is linked to `PredefinedType = "AREALOTE_DEMOLICAO"` and no longer to `PredefinedType = "AREALOTE"`

### Requirement: Navigating the graph
The graph SHALL fill the available width and height of the tab, and the user SHALL be able to pan and zoom it and fit the whole graph back into view.

#### Scenario: Fit to view
- **GIVEN** the user zoomed into part of the graph
- **WHEN** the user chooses fit to view
- **THEN** the whole graph is visible again
