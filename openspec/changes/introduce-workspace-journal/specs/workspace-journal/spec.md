# Spec Delta

## Purpose

The runtime keeps completed pairs in volatile history. A continuous session needs evidence outside its model window. Record ordered turns, outcomes and attributable revisions with scoped search and stable references.

## ADDED Requirements

### Requirement: Durable evidence
The system SHALL retain accepted inputs, terminal replies, tool exchanges and revision records with author, timestamp, stable ID and workspace order across durable store reopen.

#### Scenario: A write is retried after a lost acknowledgment
- **WHEN** a write is retried after a lost acknowledgment
- **THEN** the record appears once at its original sequence

#### Scenario: Recovery finds an unfinished turn
- **WHEN** recovery finds an unfinished turn
- **THEN** the turn is identified as interrupted without rerunning it

### Requirement: Scoped retrieval
The system SHALL provide human and agent search, ordered pagination and lookup by reference independently of context trimming.

#### Scenario: An exchange leaves context
- **WHEN** an exchange leaves context
- **THEN** its reference and matching search results still resolve within its workspace

#### Scenario: Another workspace requests the same ID
- **WHEN** another workspace requests the same ID
- **THEN** no content or metadata is disclosed
