# Spec Delta

## Purpose

Long-running work needs editable notes that survive context trimming. Add workspace JSON memory, journal references, protected entries, revision control and budgeted pins.

## ADDED Requirements

### Requirement: Working notes
The system SHALL allow humans and the agent to read, write, delete, prefix-list and search workspace JSON entries with optional descriptions and journal references.

#### Scenario: An agent stores a structured plan
- **WHEN** an agent stores a structured plan
- **THEN** the human can retrieve its exact value, scope, timestamps, revision and author

### Requirement: Revision safety
The system SHALL require the current revision for changes, journal mutations atomically and reserve protection changes for humans.

#### Scenario: A stale editor saves
- **WHEN** a stale editor saves
- **THEN** the current value survives and the caller receives a conflict

#### Scenario: The agent attempts to delete or alter a protected entry
- **WHEN** the agent attempts to delete or alter a protected entry
- **THEN** the operation fails without a revision change

#### Scenario: A human restores an earlier value
- **WHEN** a human restores an earlier value
- **THEN** a new attributable revision preserves intervening history

### Requirement: Guaranteed pins
The system SHALL allow pin and unpin and enforce aggregate serialized token limits on every change to pinned content.

#### Scenario: A pin or pinned edit exceeds its allowance
- **WHEN** a pin or pinned edit exceeds its allowance
- **THEN** the write fails with required and available counts and existing pins remain unchanged
