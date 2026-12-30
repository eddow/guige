# Design

## Context

Uses journal revisions and agent-memory budget accounting. Reserve global and workspace slots.

## Goals / Non-Goals

Provide human-owned Markdown instructions distinct from agent-editable notes. Exclude mailbox delivery and scheduling.

## Decisions

Use separate versioned Markdown documents named workspace/AGENTS.md and global/AGENTS.md in host storage. These logical names grant no disk access. Bind human writes to the console and allow read-only access and suggested edits for the agent. Reserve independent instruction budgets. Keep the global slot empty until sharing is enabled.

## Risks / Trade-offs

- Permission bypass → reject indirect writes including restore, maintenance and bulk deletion. Compare revisions and journal every accepted edit.
