# ids-export Specification

## Purpose

Lets the user turn the mapping's queries into an IDS file that states which attributes and properties a model must provide.

## Requirements

### Requirement: Generate IDS
The IDS view SHALL generate an IDS from all queries, using the selected schema and a user-editable title. The title defaults to `INE - Edificação e Demolição`. Any warnings from generation SHALL be listed. A query error or invalid input SHALL show an error message and produce no IDS.

#### Scenario: Generate with warnings
- **WHEN** the user clicks Generate IDS and some query uses an operator IDS cannot express
- **THEN** the IDS is generated and each warning is listed above the download control

#### Scenario: Query error
- **WHEN** a query has a syntax error and the user clicks Generate IDS
- **THEN** an error message describes the query error and no IDS is offered

### Requirement: Property data types
The user SHALL be able to enter property data types, one `Pset.Property=TYPE` per line, to include in the IDS. Malformed lines SHALL be reported as errors.

#### Scenario: Data type applied
- **WHEN** the user enters `Qto_SpaceBaseQuantities.GrossFloorArea=IFCAREAMEASURE` and generates
- **THEN** the generated IDS gives that property the data type IFCAREAMEASURE

### Requirement: Fill data types from the model
With a model loaded, the user SHALL be able to fill the data types field from the model. This sets one line for each property the queries mention that has a known data type in the model, sorted, and reports how many were found.

#### Scenario: Fill from model
- **WHEN** a model is loaded and the user clicks Fill data types from model
- **THEN** the field lists the data types of the properties used by the queries and a message reports the count

### Requirement: IDS preview and download
After a successful generation, the user SHALL be able to preview the IDS as highlighted XML and download it as `EdificacaoEDemolicao.ids`.

#### Scenario: Download IDS
- **WHEN** generation succeeded and the user clicks Download IDS
- **THEN** the browser receives the IDS XML file
