# Design

## Context

Requires memory-inspector and a profile identity boundary. Use an explicit local profile for the first single-user host.

## Goals / Non-Goals

Activate authorized profile memory, global instructions and reviewed promotion in the console. Exclude mailbox delivery and scheduling.

## Decisions

Implement a separate profile partition and revision log. The human manages sharing per workspace. Default deny. Resolve grants on every read, search, reference, preview and inference. Require human approval for each agent mutation including pin changes. Bind consent to profile, workspace, operation, value and revision. Reuse scoped editor and count global pins against the reserved global budget.

## Risks / Trade-offs

- Cross-workspace leakage → promotion copies only reviewed content and leaves local references behind. Revoke future access and invalidate cached prefixes. Explain that previous model inputs cannot be recalled.
