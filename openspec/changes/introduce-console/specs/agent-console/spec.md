# Spec Delta

## Purpose

Let a person converse with the workspace agent and interrupt streaming without losing input.

## ADDED Requirements

### Requirement: Chat input
The composer SHALL send nonblank text via Enter or Send, preserve Shift+Enter line breaks and avoid submission during IME composition.

#### Scenario: Rejected submission
- **WHEN** the transport rejects a message after more typing
- **THEN** the original text is recoverable without overwriting newer input

#### Scenario: Busy agent
- **WHEN** a message is accepted while running
- **THEN** it appears once with queued feedback until its turn starts

### Requirement: Transcript
The console SHALL incrementally render ordered messages and safe Markdown with highlighted completed code blocks.

#### Scenario: Reading history
- **WHEN** a reply streams while the user scrolls up and edits the draft
- **THEN** the reading position, focus, selection and completed message nodes remain stable

#### Scenario: Untrusted text
- **WHEN** a reply contains raw HTML or a script URL
- **THEN** no embedded code executes and unsafe links are inactive

### Requirement: Session controls
The console SHALL display runtime status, expose stop while running and resume after pause or failure, and release subscriptions on disposal.

#### Scenario: Stop
- **WHEN** the user stops generation
- **THEN** partial output remains marked interrupted and resume becomes available once paused

#### Scenario: Remount
- **WHEN** a disposed console is replaced
- **THEN** only the new listener handles subsequent events
