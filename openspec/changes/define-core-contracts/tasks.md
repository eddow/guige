# Tasks

## 1. Portable package

- [ ] 1.1 Confirm bootstrap-monorepo is applied by checking @guiboros/tsconfig resolution. Add private ESM packages/core with workspace:* config dependency, exports and lockfile update. Verify pnpm install --frozen-lockfile.
- [ ] 1.2 Export JSON values, identifiers, runtime states and request/reply unions. Compile an ES-only consumer importing @guiboros/core without Node or DOM globals and verify expected errors for missing IDs and function payloads.

## 2. Transport and events

- [ ] 2.1 Define async transport and exercise all four requests in a typed fake. Verify JSON round trips and matching reversed success and failure replies by workspace and request IDs.
- [ ] 2.2 Add AgentEvent and scoped subscription types. Test equal timestamps, sequence ordering and unsubscribe in the fake. Document the consumer example and verify it compiles.

## 3. Persistence and publication

- [ ] 3.1 Define record and mailbox interfaces. Type-check a consumer that reads and writes records and appends and replays events by workspace and cursor without revision IDs.
- [ ] 3.2 Add check, publish and restore contracts. Verify failed checks expose path, location and reason and cannot activate. Test exhaustive handling of success, conflict and incompatible data.
- [ ] 3.3 Document host validation and source-only restore semantics. Verify a typed example replays events after restore and run root build, typecheck, test, lint and format:check.
