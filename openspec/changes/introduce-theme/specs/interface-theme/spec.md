# Spec Delta

## Purpose

Give trusted browser and desktop surfaces a consistent visual language and accessible controls.

## ADDED Requirements

### Requirement: Shared appearance
The host SHALL support light and dark themes with semantic surface, text, accent and status colors.

#### Scenario: Switch during use
- **WHEN** the user changes appearance with an unfinished draft
- **THEN** all mounted controls change together without losing text or focus

### Requirement: Reusable controls
Shared buttons and status indicators SHALL expose accessible names and text status with visible keyboard focus for interactive elements.

#### Scenario: Production stylesheet
- **WHEN** a keyboard user tabs to an icon button in a production build
- **THEN** it has a visible focus ring and accessible label in either theme

#### Scenario: Disabled action
- **WHEN** a disabled button receives keyboard or pointer input
- **THEN** its action does not run
