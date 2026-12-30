# Design

## Context

Requires journal, memory and user instructions. Extend provider input and the mock adapter without changing transport request types.

## Goals / Non-Goals

Rebuild a deterministic prefix, maintain memory before trimming history and support recovery and manual reset. Exclude mailbox delivery and scheduling.

## Decisions

One continuous session per workspace. Extend provider input with ordered sections separate from rolling history. Keep history and messages compatible with current tests. Compose host rules, authorized global then workspace instructions, authorized global then workspace pins sorted by key, available skills and capacities, recent completed exchanges and current input once. Label notes as data. Use one snapshot for counting, preview and submission.


Reserve output and maintenance space. At a configurable threshold (initially 75% of usable input) run a serialized maintenance request with only memory tools and stage edits. Commit edits and a retained-history boundary together before evicting whole exchanges. Manual clear only advances the boundary. Reopen from checkpoint and journal. Queue maintenance at turn boundaries and honor cancellation.

## Risks / Trade-offs

- Smaller model or failed maintenance → preserve the checkpoint, pending input and pins. Explain the budget or maintenance failure and offer retry or explicit clear.
