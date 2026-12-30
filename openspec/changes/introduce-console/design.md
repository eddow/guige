# Design

## Context

Core subscriptions supply live events only. The runtime change defines the conversation event vocabulary.

## Goals / Non-Goals

Exercise ArrowJS under streaming load. Defer durable history, tool confirmations, slash commands and provider selection.

## Decisions

Expose mountConsole(element, {transport, workspaceId}) returning focus() and dispose(). Subscribe before inspect and ignore stale inspect replies after newer status events. Use core guards for message.accepted, turn.started, reply.delta, reply.ended and runtime.status. Reconcile by correlationId and messageId even if acceptance precedes the request reply.

Use keyed ArrowJS rows, batch active text per animation frame and follow only when already at the bottom. Keep the textarea independent. Use markdown-it with raw HTML disabled, restricted links and no remote images. Apply local Shiki highlighting to finished blocks via safe text nodes.

## Risks / Trade-offs

- Late render work can overwrite newer output → cancel scheduled work on disposal and check message identity before applying asynchronous results.
