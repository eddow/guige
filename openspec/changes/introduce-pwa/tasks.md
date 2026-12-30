# Tasks

## 1. Browser integration

- [ ] 1.1 Create apps/pwa and root pnpm dev command. Document setup and demo limits. Verify the app starts with one session and visible reload notice.
- [ ] 1.2 Wire shared styles, shell, console and mock runtime. Run Playwright across phone and desktop sizes for sending, queuing, hiding, reopening, stopping and resuming without duplicate replies.

## 2. Production launch

- [ ] 2.1 Add local icons, standalone manifest and production precache. Inspect built manifest and cache entries for correct icons and static assets only.
- [ ] 2.2 Run pnpm build, typecheck, test and lint via pnpm scripts. Test production preview offline after worker activation and verify a fresh mock conversation works without earlier messages.
