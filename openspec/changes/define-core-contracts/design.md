# Design

## Context

Sections 3, 4 and 7 describe process boundaries, publication and ordered delivery. Browser suspension and persistent coordination remain deployment choices.

## Goals / Non-Goals

**Goals** — Allow independent host and client implementations to compile against one package.

**Non-Goals** — Implement scheduling, validation of untrusted input at runtime, IPC, databases, provider APIs or authorization.

## Decisions

- Export ES-only TypeScript types from @guiboros/core. Use JSON values over richer structured-clone objects so remote transports can share examples with local ones. Keep functions on local interfaces only.
- Model requests as a discriminated union for submit, stop, resume and inspect. Include request and workspace IDs. Pair each request with a typed success or coded failure carrying both IDs. Use a transport with async request and event subscription returning an unsubscribe function. Keep trusted caller identity outside user-controlled messages.
- Use the product draft's AgentEvent fields and a separate runtime status union. Keep event sequence independent of timestamps to support ordered replay.
- Separate a workspace-scoped storage port for collection records and mailbox entries from revision management. Model check results with candidate and base IDs. Publish and restore accept checked references and return a new active revision or explicit failure. This avoids coupling source activation to whole-database rollback. Keep the choice of persistence engine open.

## Risks / Trade-offs

- Types disappear at runtime → downstream hosts must validate wire input and recheck candidate freshness.
- Premature API breadth → test minimal consumer examples and defer domain types to capacity packages.
