# Design

## Context

The product draft proposes Svelte. No existing host requires it.

## Goals / Non-Goals

Use ArrowJS across trusted host components. Defer generated module execution and native integrations.

## Decisions

Mount @guige/shell with injected view descriptors and a mountConsole(element) callback returning focus() and dispose(). A separately mounted sibling panel stays alive when hidden. The shell owns toggle, configurable shortcut, focus restoration, resize separator and fullscreen. Use inert background during modal presentation.

Keep navigation keyed by ID. Dispose the old view on replacement and handle mount failures and explicit view error reports locally. Offer retry and return to empty state. Test with injected fixtures, without executing generated source.

## Risks / Trade-offs

- Shared rendering does not confer trust → later generated views enter only via a scoped bridge. Clean up handlers on shell disposal.
