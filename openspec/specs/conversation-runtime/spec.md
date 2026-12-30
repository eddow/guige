# conversation-runtime Specification

## Purpose

Run a conversation in memory through the portable transport so browser clients can exercise real turn handling.

## Requirements

### Requirement: Ordered turns
The runtime SHALL accept nonblank text, acknowledge it promptly and run at most one inference per workspace in submission order.

#### Scenario: Busy workspace
- **WHEN** two submissions arrive during an active turn
- **THEN** both are acknowledged and run sequentially after it

#### Scenario: Invalid input
- **WHEN** a blank or non-string message arrives
- **THEN** a correlated failure is returned without scheduling work

### Requirement: Streaming
The runtime SHALL deliver workspace-scoped events with increasing sequence, request correlation, stable message IDs and inspectable status.

#### Scenario: Stream lifecycle
- **WHEN** a mock turn completes
- **THEN** subscribers see the user message, running state, ordered reply chunks, completion and eventual idle state

#### Scenario: Isolation
- **WHEN** a listener unsubscribes or listens to another workspace
- **THEN** it receives no further events from this workspace

### Requirement: Interruption
Stop SHALL bypass the queue, cancel active generation and pause pending turns until resume.

#### Scenario: Delayed chunk
- **WHEN** a cancelled provider yields late text
- **THEN** the text is discarded and resume processes pending input without repeating the interrupted turn

#### Scenario: Provider error
- **WHEN** a provider throws
- **THEN** the turn reports failure and pending work stays queued until resume
