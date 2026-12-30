# GuiGE

GuiGE is a **GUI-generating environment**. You describe a job in the console, and an agent builds an interface for following, directing and reviewing the work. The product reference is [Agent-Workspace-Specification.md](./Agent-Workspace-Specification.md). This repository owns the host tooling, packages and applications; it does not contain the agent's virtual workspace files.

## Requirements

- Node.js 26.13.1 (tested version; also recorded in `.nvmrc`).
- pnpm 12.21.0, pinned by `packageManager` in `package.json`.

Install from the repository root with the checked-in lockfile:

```sh
pnpm install --frozen-lockfile
```

## Workspace directories

| Directory      | Ownership                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| `apps/*`       | Host applications. They compose the shared Svelte 5 shell and platform hosts (for example desktop and PWA). |
| `packages/*`   | Portable packages. Core contracts, runtime, SDK and shell live here and stay independent of platform hosts. |
| `capacities/*` | Domain integrations. Capacities consume the SDK and own external domain behaviour.                          |
| `providers/*`  | Model provider adapters and provider-facing packages.                                                       |
| `adapters/*`   | Implementations of core ports and platform integrations used by hosts.                                      |
| `tooling/*`    | Shared build and verification tooling, including `@guige/tsconfig`.                                          |

Internal package dependencies use the `workspace:*` protocol. A missing internal package must fail resolution instead of silently coming from a registry.

## Virtual workspace separation

The agent edits virtual workspace files (`views/*.ts`, `components/*.ts`, `lib/*.ts`, `queries/*.ts`, `commands/*.ts`, `observations/*.ts`, `data/schema.ts`, `skills/<name>/SKILL.md` and `workspace.ts`) in host-private storage. Those files have a separate lifecycle from repository source and are never pnpm workspace packages. Generated ArrowJS views reach the host through a scoped bridge rather than native host imports.

## Shared checks

From the repository root, after installing dependencies:

```sh
pnpm build
pnpm typecheck
pnpm test
pnpm lint
pnpm format:check
```

- `pnpm build` and `pnpm typecheck` run the matching script recursively in every workspace package that defines it.
- `pnpm typecheck` also type-checks the root Vitest configuration and tests.
- `pnpm format` rewrites source and tooling files with Biome.
- Lint and format checks cover source and tooling only; product and planning documents (`Agent-Workspace-Specification.md` and `openspec/`) stay untouched.

Filtered checks target one package:

```sh
pnpm --filter @guige/tsconfig typecheck
pnpm --filter @guige/tsconfig build
```

The shared strict ESM TypeScript base is exported as `@guige/tsconfig/base.json`. It enables strict checking with an ES-only `lib` and an empty `types` list so platform globals such as Node's `process` are opt-in per package.
