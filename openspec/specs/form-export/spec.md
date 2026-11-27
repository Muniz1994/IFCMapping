# form-export Specification

## Purpose

Lets the user evaluate every parameter against the loaded model, review the results, and produce the filled form file.

## Requirements

### Requirement: Run all queries
The Results & form view SHALL have a Run all queries action. It evaluates every parameter's query against the loaded model, using the chosen number of decimal places, without freezing the page.

#### Scenario: Run all
- **WHEN** a model is loaded and the user clicks Run all queries
- **THEN** every parameter is evaluated and the results table is filled

### Requirement: Decimal places
The user SHALL be able to choose 0 to 6 decimal places (default 2) for numeric values in results and in the filled form. Trailing zeros are dropped and whole numbers are shown without decimals.

#### Scenario: Rounding
- **WHEN** decimal places is 2 and a query yields 12.3456
- **THEN** the value is shown and written as `12.35`

### Requirement: Results table
The results table SHALL show one row per parameter with a status (filled, empty or error), code, parameter label, value, unit and message. A summary SHALL count filled, empty and error rows.

#### Scenario: Summary counts
- **WHEN** a run yields 30 filled, 12 empty and 3 error rows
- **THEN** the summary reads `30 filled · 12 empty · 3 errors`

### Requirement: Filled form preview and download
After a run, the user SHALL be able to preview the filled form as highlighted text and download it. The form is filled with the latest run's values into the current template, and the download file name comes from the template name according to the form type.

#### Scenario: Download filled form
- **WHEN** the user has run all queries and clicks Download filled form
- **THEN** the browser receives the filled form file containing the values from that run

#### Scenario: Before any run
- **WHEN** no run has been made yet
- **THEN** the download and preview controls are not shown
