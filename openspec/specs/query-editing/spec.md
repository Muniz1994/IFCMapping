# query-editing Specification

## Purpose

Lets the user write and check each parameter's query in an editor that knows the query language, the selected IFC schema and the loaded model, and see the resulting value as they type.

## Requirements

### Requirement: Syntax highlighting
The query editor SHALL highlight the query language. It SHALL style these token kinds differently from each other: IFC class names, keywords, aggregate functions, strings, numbers, enumeration values, property set names, property names, operators, variables and `//` comments. Ligatures SHALL be off so `->` shows as typed.

#### Scenario: Highlighted query
- **WHEN** the editor contains `SUM(IfcSpace -> Qto_SpaceBaseQuantities.GrossFloorArea) // total`
- **THEN** `SUM`, `IfcSpace`, `->`, `Qto_SpaceBaseQuantities`, `GrossFloorArea` and the comment are each styled as their token kind

### Requirement: Diagnostics while typing
The editor SHALL show diagnostics (errors, warnings, info) for the query shortly after typing stops. Each diagnostic SHALL be marked at its character range with its message. Diagnostics are schema-aware, and also model-aware when a model is loaded. A result that arrives after the text has changed again SHALL be discarded.

#### Scenario: Unknown attribute
- **WHEN** the user types `IfcSpace[name = "x"]` with schema IFC4
- **THEN** an error diagnostic marks `name` and explains it is not an attribute of the class

#### Scenario: Property absent from the loaded model
- **WHEN** a model is loaded and the query uses a property set the model does not contain
- **THEN** a warning diagnostic marks the property set name

### Requirement: Completion
The editor SHALL offer completions for class names, attribute and property-set paths, properties and literal values, based on the schema and the loaded model. Completions open on Ctrl+Space, on typing a word, and right after `.`, `[`, `(`, `,`, comparison operators, `->`, `~=`, `and`, `or`, `not` or `in`. Choosing a completion that ends a path segment (such as a property set) SHALL open completion again for the next segment.

#### Scenario: Property set then property
- **WHEN** the user types `IfcSpace -> ` and picks a property set from the completion list
- **THEN** the property set name and `.` are inserted and the completion list opens again with that set's properties

### Requirement: Query changes are stored
Edits SHALL be stored in the mapping shortly after typing stops, and immediately when the editor loses focus or the user runs the query. Text set from elsewhere (an accepted proposal, an opened file) SHALL replace the editor content, unless it is the same text the editor just sent.

#### Scenario: Accepted proposal replaces text
- **WHEN** an assistant proposal for a parameter is accepted
- **THEN** that parameter's editor shows the proposed query and the mapping is marked unsaved

### Requirement: Live value
When a model is loaded, each parameter SHALL show the value of its query, re-evaluated after every stored change. It shows `= <value> <unit>` when there is a value, `error` when evaluation fails, and `no value` when the query is non-empty but yields nothing. Hovering shows the message or the query. A result from an older edit SHALL NOT overwrite a newer one. Without a model, no value is shown.

#### Scenario: Value with unit
- **WHEN** a model is loaded and a parameter with unit `m2` has a query yielding 1234.5
- **THEN** the parameter shows `= 1234.5 m2`

#### Scenario: Out-of-order results
- **WHEN** the user edits a query twice quickly and the first evaluation finishes after the second
- **THEN** the value shown is the result of the second edit

### Requirement: Run shortcut
Ctrl+Enter (Cmd+Enter on macOS) in the editor, and a "Run now" action on the parameter, SHALL store the current text and evaluate it immediately. Without a model, the user SHALL be told to load one.

#### Scenario: Run without a model
- **WHEN** no model is loaded and the user presses Ctrl+Enter in an editor
- **THEN** a notice says to load an IFC model to run queries

### Requirement: IFC schema selection
The user SHALL be able to choose the IFC schema (IFC4, IFC2X3, IFC4X3_ADD2, or a model's own schema) used for checking, completion and IDS generation. Changing it SHALL re-check every query.

#### Scenario: Switch schema
- **WHEN** the user changes the schema from IFC4 to IFC2X3
- **THEN** all queries are re-checked against IFC2X3 and their statuses update

### Requirement: Query language reference
The user SHALL be able to open the query language reference from the app.

#### Scenario: Open reference
- **WHEN** the user chooses "Query language reference"
- **THEN** the reference is shown as formatted text and can be closed
