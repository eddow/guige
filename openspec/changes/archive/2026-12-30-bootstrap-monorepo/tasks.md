# Tasks

## 1. Workspace

- [x] 1.1 Add a private ESM root, pinned pnpm, six workspace globs from the design and generated-file ignores. Verify pnpm --version reports 12.21.0.
- [x] 1.2 Add @guiboros/tsconfig under tooling/typescript and generate the shared lockfile. Verify pnpm -r list --depth -1 discovers it and pnpm install --frozen-lockfile succeeds.
- [x] 1.3 Document Node version, workspace:* dependencies, directory ownership and virtual workspace separation in README.md. Check the documented install command from the root.

## 2. Shared checks

- [x] 2.1 Export a strict ESM TypeScript base and add a fixture with expected errors for implicit any and Node globals. Verify pnpm --filter @guiboros/tsconfig typecheck and build succeed and emit the fixture on build.
- [x] 2.2 Configure Vitest with a test of the exported compiler settings, ESLint and Prettier. Verify pnpm test reports a passing test and pnpm lint and pnpm format:check pass.
- [x] 2.3 Wire recursive build and typecheck scripts and document root and filtered checks. Run pnpm build and pnpm typecheck from a clean install and verify a deliberately introduced type error fails the check before reverting the fixture edit.
