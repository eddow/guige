# Design

## Context

The repo has Vite and Vitest but no apps. The preceding four packages provide the session and UI.

## Goals / Non-Goals

Deliver a standalone launch and local demonstration. Defer persistence, remote credentials and unattended execution.

## Decisions

Compose one runtime and one workspace in apps/pwa. Import shared CSS through the Tailwind Vite plugin. Pass a closure binding transport and workspaceId to the shell console slot. Dispose both shell and runtime on teardown. Show a demo and reload notice.

Use a production-only service worker with a versioned static precache and standalone manifest with 192 and 512 pixel icons. Restrict caching to build assets. Keep the mock provider bundled for offline use.

## Risks / Trade-offs

- Stale app assets → remove obsolete app caches on activation and test a production preview in an isolated browser context.
