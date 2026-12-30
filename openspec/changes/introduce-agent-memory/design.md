# Design

## Context

Depends on workspace-journal. Provide host operations and agent tools with explicit scope.

## Goals / Non-Goals

Add workspace JSON memory, journal references, protected entries, revision control and budgeted pins. Exclude mailbox delivery and scheduling.

## Decisions

Expose get, set, delete, list by prefix, search, pin and unpin. Default to the bound workspace. Reserve explicit global scope and deny it until enabled. Store JSON, optional description and references, revision, created/updated times, actor, pin and protection flags. Compare expected revisions for every mutation and append the journal revision atomically. Restore by writing a new revision. Bind identity at the host. Only humans change protection.

## Risks / Trade-offs

- Oversized pins → share a token counter and fixed scope allowances with the context builder. Count labels and framing on every mutation including restore. Reject overflows before commit.
