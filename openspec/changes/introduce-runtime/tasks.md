# Tasks

## 1. Conversation protocol

- [ ] 1.1 Add and document the five event variants and guards in core. Test malformed payloads and compile existing transport consumers unchanged.
- [ ] 1.2 Create @guige/runtime with a controllable mock stream and in-memory transport. Verify correlated inspect and invalid submit replies in tests/runtime.test.ts.

## 2. Turn lifecycle

- [ ] 2.1 Implement per-workspace history, FIFO consumption and subscriptions. Test two queued submissions, increasing sequence, unsubscribe and isolation with Vitest.
- [ ] 2.2 Implement immediate stop, resume, failure and disposal. Test late chunks, one terminal event per turn and maximum concurrency of one even on immediate resume.
