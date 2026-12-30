# Tasks

## 1. Portable package

- [x] 1.1 Confirm bootstrap-monorepo is applied by checking @guige/tsconfig resolution. Add private ESM packages/core with workspace:* config dependency, exports and lockfile update. Verify pnpm install --frozen-lockfile.
- [x] 1.2 Export JSON values, identifiers, runtime states and request/reply unions. Compile an ES-only consumer importing @guige/core without Node or DOM globals and verify expected errors for missing IDs and function payloads.

## 2. Transport and events

- [x] 2.1 Define async transport and exercise all four requests in a typed fake. Verify JSON round trips and matching reversed success and failure replies by workspace and request IDs.
- [x] 2.2 Add AgentEvent and scoped subscription types. Test equal timestamps, sequence ordering and unsubscribe in the fake. Document the consumer example and verify it compiles.

## 3. Persistence and publication

- [x] 3.1 Define record and mailbox interfaces. Type-check a consumer that reads and writes records and appends and replays events by workspace and cursor without revision IDs.
- [x] 3.2 Add check, publish and restore contracts. Verify failed checks expose path, location and reason and cannot activate. Test exhaustive handling of success, conflict and incompatible data.
- [x] 3.3 Document host validation and source-only restore semantics. Verify a typed example replays events after restore and run root build, typecheck, test, lint and format:check.
