# Design

## Context

The repository has no manifests or existing packages. The agent's virtual files have a separate lifecycle from repository source.

## Goals / Non-Goals

**Goals** — Reproducible installation, filtered builds and a documented dependency direction.

**Non-Goals** — Application scaffolds, release automation and generated workspace dependency management.

## Decisions

- Pin the locally available pnpm 12.21.0 and record a tested Node version. Use workspace:* so missing internal packages cannot silently resolve from a registry. Recursive pnpm scripts suffice until build caching has measurable value.
- Discover apps/*, packages/*, capacities/*, providers/*, adapters/* and tooling/*. Create only tooling/typescript as @guiboros/tsconfig with a reusable strict ES-only base and a small checked fixture. Keep platform globals opt-in.
- Apps compose the shared Svelte shell and hosts. Shell and runtime depend on portable core. Adapters implement core ports. Capacities consume the SDK. Generated ArrowJS views reach the host through a scoped bridge. Keeping native imports in host packages allows a browser build.
- Root scripts run package builds and type checks in dependency order. Use Vitest for tests, ESLint for lint and Prettier for formatting. Scope checks to source and tooling so product and planning documents stay untouched.

## Risks / Trade-offs

- Empty checks can pass silently → run a real fixture that exercises the exported compiler config and emits build output.
- Ambient types can hide platform coupling → set types to an empty list in the portable base and test an expected error for a Node global.
