# Design

## Context

Depends on console, PWA and rolling-context. Inject a trusted host interface into @guige/console.

## Goals / Non-Goals

Add a permanent Memory tab with editing, history, instructions, prefix preview and context controls. Exclude mailbox delivery and scheduling.

## Decisions

Use sibling Conversation and Memory panels in the mounted ArrowJS console. Inject a scoped client for snapshots, mutations and subscriptions. Keep composer and editor drafts alive. Use native accessible controls and daisyUI. Show revision diffs, collapsible mutation activity, and a prefix preview from the runtime with private host text redacted and labeled. Keep global controls unavailable until authorized.

## Risks / Trade-offs

- Concurrent edits → show the latest revision alongside unsaved text, require explicit reconciliation and dispose listeners with the console.
