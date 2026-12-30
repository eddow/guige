# Design

## Context

Portable storage port in core and runtime integration after the PWA. Browser persistence supplies the production backing later.

## Goals / Non-Goals

Record ordered turns, outcomes and attributable revisions with scoped search and stable references. Exclude mailbox delivery and scheduling.

## Decisions

Use a host-bound append-only journal separate from provider history. Assign workspace sequence, stable ID, timestamp, actor, turn ID and record kind. Record accepted input once and terminal replies with partial text and outcome. Keep paired tool records when available. Resolve references by ID and page search by sequence. Use transactional appends and checkpoints with idempotent retry keys. Exercise reopen through a file-backed test adapter outside portable code. Use an ephemeral adapter in the demo until browser persistence replaces the fresh-start behavior.

## Risks / Trade-offs

- Interrupted commits → reopen at the last committed boundary and flag unfinished work without automatic execution.
