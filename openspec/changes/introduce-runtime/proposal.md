# Proposal

## Why

Core defines a transport but no running conversation. The first client needs predictable streaming without credentials.

## What Changes

- Implement a portable in-memory coordinator with a deterministic provider, ordered turns and cancellation.

## Capabilities

### New Capabilities

- `conversation-runtime` covers turn ordering, streaming and cancellation.

### Modified Capabilities

## Impact

packages/runtime and additive event types in packages/core. Existing transport signatures stay stable.
