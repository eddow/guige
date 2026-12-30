# Spec Delta

## Purpose

Keep the console and navigation usable throughout workspace changes and view failures.

## ADDED Requirements

### Requirement: Console access
The shell SHALL offer a visible toggle and configurable shortcut for a sliding right panel, preserving its mounted content while closed.

#### Scenario: First launch
- **WHEN** there are no published views
- **THEN** the empty workspace opens with the console available and visible

#### Scenario: Reopen
- **WHEN** a user hides and reopens the console via the shortcut
- **THEN** the same draft and ongoing conversation remain and focus returns to the composer

### Requirement: Responsive layout
The shell SHALL provide keyboard and pointer resizing, desktop fullscreen and a full-width mobile console.

#### Scenario: Narrow viewport
- **WHEN** the open panel enters a phone viewport
- **THEN** the close control remains reachable and background controls leave the tab order

### Requirement: Workspace navigation
The shell SHALL retain selection by stable view ID, expose appearance selection and isolate view failures.

#### Scenario: Refresh
- **WHEN** the selected ID disappears
- **THEN** the first available view or empty state appears

#### Scenario: Broken view
- **WHEN** a view fails during mounting
- **THEN** a recovery action appears and the console and theme toggle remain usable
