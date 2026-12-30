# Spec Delta

## Purpose

Provider input currently copies every completed pair. Growing history eventually exhausts the model window. Rebuild a deterministic prefix, maintain memory before trimming history and support recovery and manual reset.

## ADDED Requirements

### Requirement: Stable prefix
The system SHALL assemble host rules, authorized global then workspace instructions, global then workspace pins, and available skills and capacities in that order before recent history and current input on every inference.

#### Scenario: A session recovers or compacts
- **WHEN** a session recovers or compacts
- **THEN** each authorized instruction document and pin occurs once in the prefix with scope and provenance and notes cannot grant authority

#### Scenario: The selected model cannot fit required content
- **WHEN** the selected model cannot fit required content
- **THEN** submission stops with a budget explanation without silently dropping pins

### Requirement: Memory maintenance
The system SHALL serialize automatic threshold and manual compaction with inference, preserving complete recent exchanges within budget after committing maintenance edits and checkpoint together.

#### Scenario: The threshold is reached
- **WHEN** the threshold is reached
- **THEN** the agent can update memory before eviction and the next request includes those updated pins

#### Scenario: Maintenance fails or is cancelled
- **WHEN** maintenance fails or is cancelled
- **THEN** the previous checkpoint and notes survive, pending input is retained and a retry is available

### Requirement: Explicit reset
The system SHALL clear rolling exchanges at a safe turn boundary while preserving journal, notes, instructions and queued input.

#### Scenario: A user clears context and later reopens the workspace
- **WHEN** a user clears context and later reopens the workspace
- **THEN** the next request begins with the rebuilt prefix and contains no pre-clear exchanges in rolling history
