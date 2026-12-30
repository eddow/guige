# runtime-contracts Specification

## Purpose

Give shell, runtime and storage authors a shared contract usable across desktop and browser hosts.

## Requirements

### Requirement: Portable runtime requests
The contract SHALL expose asynchronous submit, stop, resume and inspect requests with workspace and request identifiers, JSON-compatible messages and correlated success or coded failure replies without platform-specific types.

#### Scenario: Concurrent requests
- **WHEN** a client receives an inspect result and a failed submit in reverse order
- **THEN** each reply identifies its workspace and originating request and the failure includes a code and message

#### Scenario: Invalid payload
- **WHEN** a consumer supplies a function as a message payload
- **THEN** the contract rejects the example during type checking

### Requirement: Workspace events
The contract SHALL expose workspace-scoped subscriptions with unsubscribe support and events carrying ID, sequence, timestamp, source, name, payload and optional correlation ID.

#### Scenario: Events share a timestamp
- **WHEN** a subscriber receives two events with the same timestamp
- **THEN** the subscriber can determine order by sequence and dispose of the subscription

### Requirement: Independent persistence
The contract SHALL expose workspace-scoped record reads and writes and mailbox append and replay independently of revision activation.

#### Scenario: Replay after a restore
- **WHEN** a consumer requests events after a sequence number following source restoration
- **THEN** the request identifies the workspace and cursor without requiring a source revision

### Requirement: Checked publication
The contract SHALL require a checked candidate and base revision for publish and restore and distinguish activation success, stale base, validation diagnostics and incompatible data.

#### Scenario: Concurrent publication
- **WHEN** a checked candidate targets a superseded base
- **THEN** the caller can represent a conflict separately from a successful revision change

#### Scenario: Invalid draft
- **WHEN** checking a draft fails
- **THEN** the result provides path, location and reason and cannot be passed as a checked candidate
