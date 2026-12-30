# Tasks

## 1. Journal storage

- [ ] 1.1 Define scoped records and transactional checkpoints in core. Verify duplicate writes and ordered pagination in tests/journal.test.ts.
- [ ] 1.2 Implement ephemeral and file-backed test adapters. Reopen after an interrupted commit and verify only committed records survive.

## 2. Runtime history

- [ ] 2.1 Capture accepted input, terminal outcomes and tool records. Verify cancellation preserves partial output and reopening never replays unfinished work automatically.
- [ ] 2.2 Expose scoped search and reference lookup. Test cross-workspace denial and successful retrieval after history trimming. Document the temporary demo storage limit.
