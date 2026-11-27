# Spec Delta

## MODIFIED Requirements

### Requirement: Assistant panel
The app SHALL have an assistant panel that the user can open and close from the header and that sits beside the main content. The panel SHALL be hidden on a first visit, leaving the main content the full width. When a conversation is empty, the panel shows a short introduction with example questions.

#### Scenario: Toggle panel
- **WHEN** the user clicks the assistant button in the header
- **THEN** the assistant panel opens, or closes if it was open

#### Scenario: Hidden on a first visit
- **GIVEN** the browser has no remembered choice for the assistant panel
- **WHEN** the user opens the app
- **THEN** the assistant panel is hidden, the main content uses the full width, and the header button shows the panel as closed

#### Scenario: Hidden panel can't be reached with the keyboard
- **GIVEN** the assistant panel is hidden
- **WHEN** the user moves through the page with Tab
- **THEN** focus never lands on the assistant's input, buttons or messages

### Requirement: Ask about a parameter
Each parameter SHALL have an "Ask the assistant" action that opens the panel and pre-fills the input with a request for help writing that parameter's query. It does not send the message. This SHALL work the same whether the panel was open or hidden.

#### Scenario: Ask about AISU003
- **WHEN** the user chooses "Ask the assistant" on `AISU003`
- **THEN** the panel opens with the input pre-filled to ask for help with `AISU003`'s query, focused and not sent

#### Scenario: Ask while the panel is hidden
- **GIVEN** the assistant panel is hidden
- **WHEN** the user chooses "Ask the assistant" on `AISU003`
- **THEN** the panel opens with the input pre-filled to ask for help with `AISU003`'s query, focused and not sent

## ADDED Requirements

### Requirement: Panel visibility is remembered per browser
Whether the assistant panel is open SHALL be remembered in the browser and applied on the next visit and after a page reload. It SHALL NOT be stored in the mapping file. If browser storage is unavailable, the panel starts hidden and the user's choice lasts for the current page only.

#### Scenario: Left open
- **GIVEN** the user opened the assistant panel and then reloaded the page
- **WHEN** the app finishes loading
- **THEN** the assistant panel is open

#### Scenario: Left closed
- **GIVEN** the user closed the assistant panel and then reloaded the page
- **WHEN** the app finishes loading
- **THEN** the assistant panel is hidden

#### Scenario: Storage unavailable
- **GIVEN** the browser blocks site storage
- **WHEN** the user opens the app
- **THEN** the assistant panel is hidden, and opening it still works for the current page

### Requirement: Closing the panel keeps its contents
Hiding the assistant panel SHALL NOT discard anything in it. The conversation, text typed but not sent, and a reply in progress SHALL be as the user left them when the panel is reopened during the same visit, and the panel SHALL reopen at the width the user last gave it.

#### Scenario: Unsent text kept
- **GIVEN** the user typed a question in the assistant input without sending it
- **WHEN** the user closes the panel and opens it again
- **THEN** the typed question is still in the input

#### Scenario: Reply continues while hidden and can be stopped
- **GIVEN** a reply is streaming
- **WHEN** the user closes the panel and opens it again before the reply ends
- **THEN** the reply has kept growing, and stopping it works as described in "Stop a reply"

#### Scenario: Width kept
- **GIVEN** the user dragged the assistant panel wider
- **WHEN** the user closes the panel and opens it again
- **THEN** the panel opens at the width the user dragged it to
