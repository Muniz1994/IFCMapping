# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Dependencies graph tab`
- TO: `### Requirement: Dependencies graph view`

## MODIFIED Requirements

### Requirement: Dependencies graph view
The Information requirements tab SHALL have a Graph view showing a graph with one node per parameter and one node per IFC condition or value that the parameters' queries use. It SHALL work without a loaded model.

#### Scenario: Open the tab
- **WHEN** the user opens the Graph view of the Information requirements tab
- **THEN** every parameter of the mapping appears as a node showing its id and label, and every condition and value its queries use appears as a node

#### Scenario: No model loaded
- **GIVEN** no IFC model is loaded
- **WHEN** the user opens the Graph view
- **THEN** the graph is shown in full

### Requirement: Conditions and values grouped by IFC class
Each condition and value node SHALL belong to the IFC class it applies to, and the nodes of one class SHALL be shown inside a box for that class, in the category sections described in "Category sections in class boxes". A filter condition SHALL be labelled with its comparison (for example `PredefinedType = "AREALOTE"`), and a value read by the query with an arrow and its path (for example `-> Qto_SpaceBaseQuantities.GrossFloorArea`), leaving out the set name inside a set's section. A parameter SHALL be linked to every condition and value its query uses.

#### Scenario: Single-lookup parameter
- **GIVEN** AISU001's query is `FIRST(IfcSpace[PredefinedType = "AREALOTE"] -> Qto_SpaceBaseQuantities.GrossFloorArea)`
- **WHEN** the graph is shown
- **THEN** AISU001 is linked to `PredefinedType = "AREALOTE"` and to `-> GrossFloorArea` in the `Qto_SpaceBaseQuantities` section, both inside the IfcSpace box

#### Scenario: Class used without conditions or values
- **GIVEN** a query is `COUNT(IfcDoor)`
- **WHEN** the graph is shown
- **THEN** its parameter is linked to the IfcDoor box itself

### Requirement: Parameter status and filter
Each parameter node SHALL show the parameter's current status (ok, empty, warning or error) the same way the Mappings tab does. The Mappings tab's text filter and status filter SHALL also decide which parameter nodes the graph shows. A condition or value node that no shown parameter uses, or whose categories are all hidden by the Information requirements tab's category filter, SHALL be hidden. A parameter node SHALL stay shown when the category filter hides its links.

#### Scenario: Filter by text
- **GIVEN** the text filter is `AISU03`
- **WHEN** the user opens the Graph view
- **THEN** only parameters matching `AISU03` are shown, with only the conditions and values they use

#### Scenario: Hide a category
- **GIVEN** the Types category is hidden
- **WHEN** the user opens the Graph view
- **THEN** no `PredefinedType` condition nodes are shown, and every parameter still is

## ADDED Requirements

### Requirement: Category sections in class boxes
Inside a class box, nodes SHALL be grouped in sections: Types, Attributes, one section per property set and one per quantity set, each set marked standard or custom, and a Combined section for conditions that test data of more than one section. Inside a set's section, node labels SHALL leave out the set name.

#### Scenario: Sections of IfcSpace
- **GIVEN** queries filter IfcSpace on `PredefinedType` and `PTMU_Licenciamento.Uso` and read `Qto_SpaceBaseQuantities.GrossFloorArea`
- **WHEN** the graph is shown
- **THEN** the IfcSpace box has a Types section, a `PTMU_Licenciamento` section marked custom, and a `Qto_SpaceBaseQuantities` section marked standard

#### Scenario: Shortened label in a property set section
- **GIVEN** a query filters `IfcSpace[PTMU_Licenciamento.Uso = "HABITACAO"]`
- **WHEN** the graph is shown
- **THEN** the `PTMU_Licenciamento` section of the IfcSpace box contains a node labelled `Uso = "HABITACAO"`

#### Scenario: Condition across sections
- **GIVEN** a query filters `IfcSpace[PredefinedType = GFA or PTMU_Licenciamento.Publico = true]`
- **WHEN** the graph is shown
- **THEN** that condition is one node in the Combined section of the IfcSpace box
