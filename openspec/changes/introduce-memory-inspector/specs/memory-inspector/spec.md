# Spec Delta

## Purpose

People need to inspect and correct what GuiGE remembers directly in chat. Add a permanent Memory tab with editing, history, instructions, prefix preview and context controls.

## ADDED Requirements

### Requirement: Console editing
The system SHALL provide a keyboard-accessible Memory tab with scoped search, grouped keys, text and JSON editing, pinning, protection, deletion, revision history and restore, plus a separate Markdown instruction editor.

#### Scenario: A user switches from chat to edit a pin and returns
- **WHEN** a user switches from chat to edit a pin and returns
- **THEN** the saved value is visible in memory and the composer draft survives

#### Scenario: A concurrent agent edit conflicts with a draft
- **WHEN** a concurrent agent edit conflicts with a draft
- **THEN** both versions remain available for review without silent overwrite

### Requirement: Transparency
The system SHALL show attributable memory changes in collapsible conversation activity and preview the ordered prefix with section usage and total context budget.

#### Scenario: An agent pins a note
- **WHEN** an agent pins a note
- **THEN** its activity links to the revision and the preview shows the scoped value and updated token usage

### Requirement: Separate controls
The system SHALL offer Compact now, Clear context and separately confirmed Clear workspace memory with explicit consequences.

#### Scenario: A user confirms Clear context
- **WHEN** a user confirms Clear context
- **THEN** the preview retains instructions and pins

#### Scenario: A user confirms Clear workspace memory
- **WHEN** a user confirms Clear workspace memory
- **THEN** workspace notes including pins are removed while instructions, global notes and the journal survive
