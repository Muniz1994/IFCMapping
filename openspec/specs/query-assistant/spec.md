# query-assistant Specification

## Purpose

Lets the user ask an AI assistant about the mapping and the model and get query proposals that the user accepts or rejects, without the model file leaving the computer.

## Requirements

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

### Requirement: Send a message
The user SHALL send a message with Enter or the send button. Shift+Enter inserts a new line. Empty messages are not sent. While a reply is in progress, another message cannot be sent.

#### Scenario: Enter sends
- **WHEN** the user types a question and presses Enter
- **THEN** the message appears in the conversation, the input is cleared, and a reply starts

#### Scenario: Shift+Enter
- **WHEN** the user presses Shift+Enter in the input
- **THEN** a new line is inserted and nothing is sent

### Requirement: Streamed reply
The assistant's reply text SHALL appear progressively as it is generated, formatted as Markdown. The conversation SHALL scroll to keep the latest text visible. A progress indicator is shown until the reply ends.

#### Scenario: Progressive text
- **WHEN** the assistant is generating a long answer
- **THEN** the text grows in the panel before the answer is complete

### Requirement: Tool activity
Each tool the assistant uses SHALL be shown in the reply as a short line with a readable label (for example "Searching the model: Pset_SpaceCommon") and abbreviated arguments. Failed tool calls are marked as errors, and their detail can be seen on hover. Text after a tool line starts a new block. Successful proposals are shown as proposal cards instead of tool lines.

#### Scenario: Model search shown
- **WHEN** the assistant searches the model for `Area`
- **THEN** a line `Searching the model: Area` appears in the reply

### Requirement: Stop a reply
The user SHALL be able to stop a reply in progress. The unfinished turn is discarded from the conversation history so the next message works normally.

#### Scenario: Stop mid-reply
- **WHEN** the user stops a reply while it is streaming
- **THEN** streaming ends, the panel accepts a new message, and the next reply does not depend on the stopped turn

### Requirement: Errors are shown in the conversation
Assistant failures SHALL be shown as an error message in the reply, and the panel SHALL stay usable. Failures include missing credentials, rate limits, connection errors and API errors. Missing credentials SHALL produce a message explaining how to configure them.

#### Scenario: No API key
- **WHEN** no Anthropic credentials are configured and the user sends a message
- **THEN** the reply shows a message explaining how to set `ANTHROPIC_API_KEY` or log in, and restart the app

### Requirement: Query proposals
When the assistant proposes a query for a parameter, the proposal SHALL appear both in the conversation and on that parameter. Each shows the query and, if a model is loaded, its value. In the conversation it also shows the parameter id; on the parameter it also shows the explanation. Each has Accept and Reject. The conversation copy also has Show, which reveals and scrolls to the parameter.

#### Scenario: Proposal appears in both places
- **WHEN** the assistant proposes a query for `AISU006`
- **THEN** a proposal card appears in the reply and on the `AISU006` parameter

#### Scenario: Show parameter
- **WHEN** the user clicks Show on a proposal in the conversation
- **THEN** the `AISU006` parameter is made visible even if filtered out, and scrolled into view

### Requirement: Resolve a proposal
Accepting a proposal SHALL set the parameter's query to the proposed query. Rejecting leaves the query unchanged. Either way, the proposal is removed from the parameter, and the conversation copy loses its buttons and shows "Accepted" or "Rejected".

#### Scenario: Accept from the parameter
- **WHEN** the user clicks Accept on a proposal shown on the parameter
- **THEN** the parameter's query becomes the proposed query, the mapping is marked unsaved, the proposal disappears from the parameter, and the conversation copy shows "Accepted"

### Requirement: Ask about a parameter
Each parameter SHALL have an "Ask the assistant" action that opens the panel and pre-fills the input with a request for help writing that parameter's query. It does not send the message. This SHALL work the same whether the panel was open or hidden.

#### Scenario: Ask about AISU003
- **WHEN** the user chooses "Ask the assistant" on `AISU003`
- **THEN** the panel opens with the input pre-filled to ask for help with `AISU003`'s query, focused and not sent

#### Scenario: Ask while the panel is hidden
- **GIVEN** the assistant panel is hidden
- **WHEN** the user chooses "Ask the assistant" on `AISU003`
- **THEN** the panel opens with the input pre-filled to ask for help with `AISU003`'s query, focused and not sent

### Requirement: New conversation
The user SHALL be able to start a new conversation when no reply is in progress. This clears the messages and resets the conversation history and usage display.

#### Scenario: Reset
- **WHEN** the user clicks New conversation
- **THEN** the panel shows only the introduction and the next message starts a fresh conversation

### Requirement: Model and usage display
The panel SHALL show the assistant's model name and the conversation's cumulative token usage (input, cached input, output), updated after each reply.

#### Scenario: Usage after a reply
- **WHEN** a reply finishes
- **THEN** the usage line shows updated input, cached and output token counts

### Requirement: Model privacy and changes
The assistant SHALL only receive a text summary of the loaded model and the results of its own searches and checks, never the model file. If the user loads a different model mid-conversation, the assistant SHALL be told on the next message.

#### Scenario: Model loaded mid-conversation
- **WHEN** the user loads a model after the conversation started and then asks a question
- **THEN** the assistant answers with knowledge of the newly loaded model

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
