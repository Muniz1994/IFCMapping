# ui-theming Specification

## Purpose

Lets the user choose how the app looks, from a curated set of themes and a light, dark or system mode, with every part of the interface, including the query editor, following that choice and staying readable.

## Requirements

### Requirement: Curated themes
The app SHALL offer a fixed set of themes shipped with the app, including "Classic", which reproduces the current palette. Classic SHALL be the default.

#### Scenario: First launch
- **WHEN** the user opens the app for the first time in a browser
- **THEN** the Classic theme is applied

### Requirement: Theme picker
The header SHALL have a theme picker listing each theme by name with a few colour swatches. Choosing a theme SHALL apply it to the whole interface immediately, without reloading.

#### Scenario: Change theme
- **WHEN** the user picks a different theme
- **THEN** colours, corner radius, shadows and fonts of the whole interface change to that theme at once

### Requirement: Light, dark and system mode
The user SHALL be able to choose light, dark or system mode, independently of the theme. System mode follows the operating system's preference and SHALL update when that preference changes.

#### Scenario: System mode follows the OS
- **WHEN** the mode is System and the operating system switches from light to dark
- **THEN** the app switches to the dark variant of the current theme

### Requirement: Choices are remembered per browser
The chosen theme and mode SHALL be remembered in the browser and applied on the next visit before the page is first drawn, so the wrong theme never flashes. They SHALL NOT be stored in the mapping file. If browser storage is unavailable, the defaults apply.

#### Scenario: Reload keeps the theme
- **WHEN** the user picks a theme and dark mode, then reloads the page
- **THEN** the page is drawn in that theme and mode from the first paint

### Requirement: Editor and status colours follow the theme
The query editor, including its background, border, focus ring, selection, completion list, diagnostic tooltips and syntax colours, SHALL follow the current theme and mode. Status indicators (valid, warning, error) and highlighted values SHALL use colours defined for the current theme and mode.

#### Scenario: Editor in light mode
- **WHEN** the user switches to light mode
- **THEN** the query editor shows a light background with syntax colours of the light variant

### Requirement: Readable contrast
For every shipped theme in both light and dark mode, syntax colours and status colours SHALL have a WCAG contrast ratio of at least 4.5:1 against the surface they are drawn on. A theme that fails SHALL NOT ship.

#### Scenario: Theme with low-contrast chart colour
- **WHEN** a theme's default syntax colour has a contrast ratio below 4.5:1 against the editor background
- **THEN** the theme build reports the failure, and the theme is only accepted after it gets an override colour that passes

### Requirement: Works offline
All theme fonts SHALL be bundled with the app, so the interface looks the same without an internet connection.

#### Scenario: No network
- **WHEN** the app is used without internet access
- **THEN** every theme shows its own fonts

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
