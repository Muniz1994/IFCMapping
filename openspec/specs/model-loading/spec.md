# model-loading Specification

## Purpose

Lets the user load an IFC model that queries are checked and evaluated against, while the model stays on the user's computer.

## Requirements

### Requirement: Load an IFC model
The user SHALL be able to load an `.ifc` file. Progress SHALL be shown while it opens. The file SHALL stay on the local machine: it is only processed by the local app, and the assistant receives only a summary. An unreadable file SHALL produce an error message and leave any previously loaded model in place.

#### Scenario: Successful load
- **WHEN** the user loads a valid IFC file
- **THEN** the header shows the file name and its schema, and a message reports the number of objects in the model

#### Scenario: Invalid file
- **WHEN** the user loads a file that cannot be opened as IFC
- **THEN** an error message says the file could not be opened and the previous model, if any, is still loaded

### Requirement: Large models
Loading SHALL work for IFC files of at least several hundred megabytes. The app SHALL stay responsive (other actions are not frozen) while the model is being opened.

#### Scenario: Large file
- **WHEN** the user loads a 300 MB IFC file
- **THEN** progress is shown, the file loads, and the page does not freeze

### Requirement: Schema follows the model
When the loaded model's schema differs from the selected schema, the app SHALL switch to the model's schema, add it to the schema choices if it is not there, and tell the user.

#### Scenario: IFC2X3 model while IFC4 is selected
- **WHEN** IFC4 is selected and the user loads an IFC2X3 model
- **THEN** the schema switches to IFC2X3 and a notice says it was changed to match the model

### Requirement: Re-check and re-evaluate after loading
After a model loads, every query SHALL be re-checked, so model-aware warnings appear, and re-evaluated, so live values appear.

#### Scenario: Values appear
- **WHEN** a model finishes loading
- **THEN** each parameter with a query shows its value or `no value` or `error`

### Requirement: Prompt to load when needed
Actions that need a model (Run all queries, Fill data types from model, running a single query) SHALL tell the user to load a model when none is loaded. Run all queries SHALL also open the load dialog.

#### Scenario: Run all without a model
- **WHEN** no model is loaded and the user clicks Run all queries
- **THEN** a warning says to load an IFC model and the load dialog opens
