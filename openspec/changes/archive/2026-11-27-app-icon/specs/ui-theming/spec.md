# Spec Delta

## ADDED Requirements

### Requirement: App icon in the header
The header SHALL identify the app with the IFCMapping icon alone, without the app name as text. The icon SHALL have "IFCMapping" as its accessible name. The page title SHALL stay "IFCMapping".

#### Scenario: Header shows the icon only
- **WHEN** the user opens the app
- **THEN** the header starts with the IFCMapping icon, no "IFCMapping" text is shown next to it, and a screen reader announces the icon as "IFCMapping"

### Requirement: App icon follows light and dark mode
The header icon SHALL use the original icon colours in light mode and a lighter variant, with the same shapes and hues, in dark mode, following the app's chosen mode rather than the operating system's. Every colour of the variant shown SHALL have a contrast ratio of at least 3:1 against the background of every shipped theme in that mode.

#### Scenario: Dark mode on a light operating system
- **GIVEN** the operating system uses a light appearance
- **WHEN** the user selects dark mode in the app
- **THEN** the header shows the lighter icon variant

#### Scenario: Theme makes the icon unreadable
- **WHEN** a theme's dark background gives any colour of the dark icon variant a contrast ratio below 3:1
- **THEN** the automated checks fail until the theme or the icon colours are changed

### Requirement: Browser tab icon
The browser tab SHALL show the IFCMapping icon. It SHALL use the lighter colours when the operating system uses a dark appearance, and the original colours otherwise. The icon SHALL be served by the app itself, so it shows without an internet connection.

#### Scenario: Tab icon
- **WHEN** the user opens the app in a browser
- **THEN** the tab shows the IFCMapping icon instead of an emoji

#### Scenario: Dark operating system
- **GIVEN** the operating system uses a dark appearance
- **WHEN** the user opens the app in a browser that supports colour-scheme-aware SVG icons
- **THEN** the tab icon uses the lighter colours
