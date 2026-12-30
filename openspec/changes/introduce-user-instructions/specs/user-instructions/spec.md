# Spec Delta

## Purpose

Users need standing guidance that survives context resets and memory deletion. Provide human-owned Markdown instructions distinct from agent-editable notes.

## ADDED Requirements

### Requirement: Human ownership
The system SHALL keep scoped Markdown instructions separately versioned and permit only human edits, deletion and restoration.

#### Scenario: An agent submits an edit through a memory operation
- **WHEN** an agent submits an edit through a memory operation
- **THEN** the instructions remain unchanged and the agent may present a suggestion for human review

#### Scenario: A human saves an oversized or stale revision
- **WHEN** a human saves an oversized or stale revision
- **THEN** the last accepted document remains active and the error explains the conflict or budget

### Requirement: Standing guidance
The system SHALL retain authorized instructions across context clearing, memory deletion, compaction and recovery.

#### Scenario: A user clears ordinary memory
- **WHEN** a user clears ordinary memory
- **THEN** the same instructions remain readable and available for the next prefix

#### Scenario: A workspace has no global grant
- **WHEN** a workspace has no global grant
- **THEN** only workspace guidance is available
