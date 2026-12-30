# Design

## Context

Core exposes RuntimeTransport and generic AgentEvent. Inspect returns status only.

## Goals / Non-Goals

Prove turn handling with an injected deterministic async stream. Defer durable replay, network providers and capacity execution.

## Decisions

Keep the transport signatures. Export a typed event union and guards in core. Use human message.accepted {messageId,text,queued} and system turn.started {messageId}, reply.delta {messageId,text}, reply.ended {messageId,outcome,error?} and runtime.status {status}. Outcomes are completed, interrupted or failed. Use the submit requestId as correlationId throughout the turn and one assistant messageId from start to end.

Use a FIFO per workspace and a single consumer. Keep conversation context in memory and give the provider only prior completed turns plus current input. Stop invalidates the active token immediately and signals cancellation. Resume waits for cancellation cleanup before draining. Inspect stays responsive.

## Risks / Trade-offs

- Late chunks can race cancellation → guard every emission and terminal transition with the active token. Test with controllable streams.
