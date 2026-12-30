# Spec Delta

## Purpose

Some preferences should travel between workspaces under explicit human control. Activate authorized profile memory, global instructions and reviewed promotion in the console.

## ADDED Requirements

### Requirement: Profile scope
The system SHALL isolate profiles, default workspace access to denied and expose authorized global notes and human instructions through explicit scope without shadowing local keys.

#### Scenario: An authorized workspace has a matching local key
- **WHEN** an authorized workspace has a matching local key
- **THEN** the console and prefix distinguish both values and global content comes first within its section

#### Scenario: A human revokes access
- **WHEN** a human revokes access
- **THEN** future reads, searches, previews and assembled prefixes exclude the revoked content

### Requirement: Reviewed sharing
The system SHALL let humans edit global entries and instructions and require specific human approval for each proposed agent note mutation or promotion.

#### Scenario: The user declines promotion
- **WHEN** the user declines promotion
- **THEN** the workspace note remains and no global revision is created

#### Scenario: An approved target changes before commit
- **WHEN** an approved target changes before commit
- **THEN** the stale approval fails and a fresh review is required

#### Scenario: The user approves a local copy
- **WHEN** the user approves a local copy
- **THEN** only the reviewed value and metadata enter the global store and local references remain private
