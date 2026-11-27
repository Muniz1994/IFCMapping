# Proposal

## Why

The assistant panel opens on every visit and takes about a third of the window, though most of the work (writing queries, checking results, exporting) doesn't need it. Users should get the full width by default and open the assistant when they want it. Making closed the normal state also exposes a defect that the always-open default hides: "Ask the assistant" on a parameter opens the panel with an empty input instead of the pre-filled request.

## What Changes

- The assistant panel is hidden on a first visit. The header button still opens and closes it.
- Whether the panel is open is remembered per browser, like the theme and mode, and restored on the next visit. It is not stored in the mapping. If browser storage is unavailable, the panel starts hidden.
- Closing the panel keeps everything in it: the conversation, text typed but not sent, and a reply in progress. When the panel is reopened, a reply that is still streaming can be stopped.
- "Ask the assistant" on a parameter opens a hidden panel with the input pre-filled and focused, as it already does when the panel is open.
- While hidden, the panel's contents can't be reached with the keyboard.
- A reopened panel keeps the width the user last dragged it to during the visit.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `query-assistant`: "Assistant panel" now says the panel is hidden on a first visit and can't be reached with the keyboard while hidden. "Ask about a parameter" now states that it works when the panel was hidden. Two new requirements cover remembering the panel's open state per browser, and keeping the panel's contents (conversation, unsent text, a reply in progress, width) when it is closed.

## Impact

- `web/src/state/ui.ts`: initial `assistantOpen` read from browser storage (default closed), and saved when it changes.
- `web/src/App.tsx`: the assistant becomes a collapsible resizable panel that stays mounted while hidden, instead of being removed from the page.
- `web/src/features/assistant/AssistantPanel.tsx`: the pre-fill and focus from "Ask the assistant" work when the panel was hidden. The panel is not focusable while collapsed.
- A small storage helper shared with the theme code, or the same try/catch pattern used in `web/src/features/theme/theme.ts`.
- `web/dist` is rebuilt and committed.
- No API, server or mapping-file changes.
