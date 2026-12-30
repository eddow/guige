# Proposal

## Why

Provider input currently copies every completed pair. Growing history eventually exhausts the model window.

## What Changes

- Rebuild a deterministic prefix, maintain memory before trimming history and support recovery and manual reset.

## Capabilities

### New Capabilities

- `rolling-context` covers bounded session reconstruction.

### Modified Capabilities

## Impact

Requires journal, memory and user instructions. Extend provider input and the mock adapter without changing transport request types.
