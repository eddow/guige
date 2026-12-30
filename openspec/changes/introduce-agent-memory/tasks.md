# Tasks

## 1. Memory operations

- [ ] 1.1 Expose workspace JSON CRUD, prefix listing, search and references to human and agent clients. Verify round trips and disabled global access.
- [ ] 1.2 Commit revision and journal record together. Test conflicts, deletion and restoration with author attribution and failure injection.

## 2. Protection and budgets

- [ ] 2.1 Bind caller identity in the host. Test denied agent protection changes and edits including restore and delete.
- [ ] 2.2 Implement shared section counting and pin controls. Test exact limits and atomic rejection of oversized pin, edit and restore operations.
