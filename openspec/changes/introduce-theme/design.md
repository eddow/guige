# Design

## Context

No host UI exists. The proposed Svelte shell would duplicate the rendering stack used for generated views.

## Goals / Non-Goals

Deliver shared host styling and only the first needed controls. Generated-code access and sandbox CSS remain separate.

## Decisions

Export a Tailwind 4 CSS entry from @guige/theme with daisyUI 5 light and dark themes. Explicitly scan workspace UI, shell, console and app source paths relative to the stylesheet. Use literal classes and semantic tokens. Set data-theme on the host root, initially following system preference until a session override.

Use @arrow-js/core in @guige/ui for an icon button and status badge backed by native semantics. Keep runtime dependencies out. Provide a small Vite fixture and Playwright check usable before apps/pwa exists.

## Risks / Trade-offs

- Missing styles in distribution → exercise computed styles from a production fixture with a control defined outside the entry package.
