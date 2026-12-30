# Proposal

## Why

The desktop and browser shells need to communicate with a runtime that can live in another process. A portable public contract lets bots build each side independently.

## What Changes

- Add @guiboros/core with typed runtime messages, a transport interface and storage and publication interfaces.
- Supply executable contract examples and compile-time rejection tests.

## Capabilities

### New Capabilities

- `runtime-contracts` defines portable requests, events, failures and workspace persistence boundaries.

### Modified Capabilities

## Impact

Apply after bootstrap-monorepo. Adds packages/core and updates the shared lockfile. Concrete hosts and adapters remain separate changes.
