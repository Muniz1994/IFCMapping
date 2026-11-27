# parameter-mapping Specification

## Purpose

Lets the user maintain the set of form parameters and their queries (the mapping), and save, open and exchange it, while working in a single local session.

## Requirements

### Requirement: Initial mapping on startup
On startup the app SHALL load `mapping.json` from the project folder if it exists. Otherwise it SHALL build the mapping from the default form template's parameters, and import queries from a legacy `queries.json` when one exists. In both cases it SHALL apply the form's legacy id renames and tell the user where the mapping came from.

#### Scenario: Saved mapping exists
- **WHEN** the app starts and `mapping.json` exists
- **THEN** the parameter list shows the parameters from `mapping.json` and a notice says it was loaded

#### Scenario: Only a legacy queries file exists
- **WHEN** the app starts without `mapping.json` but with `queries.json`
- **THEN** the parameters come from the default template, matching queries are filled from `queries.json`, and a notice says that Save will write `mapping.json`

### Requirement: Session survives page reload
The mapping, including unsaved edits, the loaded model, the selected schema and the assistant conversation SHALL be kept by the running app across browser reloads, until the app process stops.

#### Scenario: Reload with unsaved edits and a model
- **WHEN** the user edits a query without saving, loads a model, and reloads the browser page
- **THEN** the edited query, the loaded model and the conversation are still present and the unsaved state is still indicated

### Requirement: Parameter list
The Mappings view SHALL list every parameter with its id, title (label, or id when there is no label, followed by the unit in brackets when present), status, current value, notes toggle, and actions.

#### Scenario: Parameter with label and unit
- **WHEN** a parameter has id `AISU006`, label `Área bruta` and unit `m2`
- **THEN** its entry shows the id badge and the title `Área bruta [m2]`

### Requirement: Parameter status
Each parameter SHALL show one of these statuses: empty (no query), valid, has warnings, or has errors. Warnings and errors come from the latest check of its query.

#### Scenario: Query with an error
- **WHEN** a parameter's query fails the check with an error diagnostic
- **THEN** its status shows "has errors"

#### Scenario: Query cleared
- **WHEN** the user deletes all text in a parameter's query
- **THEN** its status shows "empty"

### Requirement: Filter parameters
The user SHALL be able to filter the list by text and by status (All, Empty, Problems). The text filter matches a parameter when every whitespace-separated word appears, ignoring case, in its id, label, query or notes. Problems means warnings or errors.

#### Scenario: Text and status filter combined
- **WHEN** the user types `area bruta` and selects Problems
- **THEN** only parameters whose id, label, query or notes contain both words and whose status is warning or error are shown

### Requirement: Progress summary
The Mappings view SHALL show how many parameters have a query out of the total, and how many have problems when there are any.

#### Scenario: Some problems
- **WHEN** 30 of 45 parameters have a query and 2 have warnings or errors
- **THEN** the summary reads `30 of 45 have a query · 2 with problems`

### Requirement: Add parameter
The user SHALL be able to add a parameter with id, label, unit and notes. An empty id or an id that already exists SHALL be rejected with a message, and the dialog stays open. After adding, the new parameter is shown and scrolled into view.

#### Scenario: Duplicate id
- **WHEN** the user adds a parameter with an id that already exists
- **THEN** an error message says the parameter already exists and nothing is added

### Requirement: Edit parameter details
The user SHALL be able to edit a parameter's label, unit and notes. The id is read-only.

#### Scenario: Change unit
- **WHEN** the user changes a parameter's unit and saves the dialog
- **THEN** the parameter's title shows the new unit and the mapping is marked unsaved

### Requirement: Delete parameter
The user SHALL be able to delete a parameter after confirming.

#### Scenario: Confirm delete
- **WHEN** the user chooses Delete on a parameter and confirms
- **THEN** the parameter is removed from the list and the mapping is marked unsaved

#### Scenario: Cancel delete
- **WHEN** the user chooses Delete on a parameter and cancels
- **THEN** the parameter remains

### Requirement: Parameter notes
Each parameter SHALL have free-text notes that can be shown, hidden and edited inline. Notes are visible by default when non-empty, the notes control shows whether notes exist, and the assistant can read them.

#### Scenario: Add notes
- **WHEN** the user opens the notes of a parameter without notes and types text
- **THEN** the notes are stored on the parameter, the notes control shows that notes exist, and the mapping is marked unsaved

### Requirement: Unsaved changes indicator and Save
Any change to the mapping SHALL mark it as unsaved, and the Save control SHALL show this. Save SHALL write the mapping to `mapping.json` in the project folder in the existing mapping file format and clear the unsaved state.

#### Scenario: Save
- **WHEN** the mapping has unsaved changes and the user clicks Save
- **THEN** `mapping.json` is written, a confirmation is shown, and the unsaved indicator is cleared

### Requirement: Download mapping
The user SHALL be able to download the current mapping, including unsaved changes, as `mapping.json`.

#### Scenario: Download
- **WHEN** the user chooses Download mapping
- **THEN** the browser receives a `mapping.json` file with the current parameters and queries

### Requirement: Open mapping or queries file
The user SHALL be able to open a JSON file. A mapping file (an object with `parameters`) replaces the whole mapping. A flat queries file (`{id: query}`) only sets the queries of parameters with matching ids, and reports any ids it ignored. Legacy id renames are applied, and invalid files are rejected with a message.

#### Scenario: Flat queries file with unknown ids
- **WHEN** the user opens a queries file containing ids `AISU001` (known) and `XYZ` (unknown)
- **THEN** the query of `AISU001` is replaced, a message says `XYZ` was ignored, and the mapping is marked unsaved

#### Scenario: Invalid file
- **WHEN** the user opens a file that is not valid JSON or not a JSON object
- **THEN** an error message is shown and the mapping is unchanged

### Requirement: Load form template
The user SHALL be able to load a form template file of the form's type. Parameters in the template but missing from the mapping are added. Existing parameters keep their queries and notes and get the template's label and unit. The app reports how many parameters were added, and the header shows the form name, template file name and parameter count.

#### Scenario: Template with new parameters
- **WHEN** the user loads a template that contains 3 parameters not in the mapping
- **THEN** 3 parameters are added, existing queries are unchanged, a message reports 3 new parameters, and the mapping is marked unsaved

#### Scenario: Unreadable template
- **WHEN** the user loads a file that cannot be parsed as the form's template
- **THEN** an error message is shown and the mapping and template are unchanged
