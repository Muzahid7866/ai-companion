# Companion — VS Code workspace

## Start
1. Extract the ZIP and open the **companion** folder in VS Code (File > Open Folder).
2. Open a terminal and run `cd mobile`, then `npm ci`, then `npm start`.
3. Press `w` for web preview, or run Android via an SDK 56-compatible Expo Go / Android emulator. No purchased hosting is required.
4. For the existing backend fixture, open another terminal at the root and run `node api/mock.mjs`. It only supports the contract's demo chat route; the frontend workspace does not connect to it yet.

## Ownership
- ChatGPT/Codex: mobile only — UI, navigation, screen implementations, typed API adapter, Android verification.
- Claude.ai: api and db only — Express + PostgreSQL, auth and conversation/memory/voice provider integrations.
- Shared: docs/api.md and db/schema.sql. Coordinate any changes before merging.

## Structure
```
companion/
  mobile/
    App.tsx             native navigation shell
    src/components/     reusable UI
    src/screens/        screen workspaces
    src/theme/          design tokens
    src/types/          shared API types
    src/services/       typed API adapter + tests
    src/hooks/          session and screen hooks (next)
    assets/             approved assets
  api/                  Claude backend and original mock tests
  db/                   Claude PostgreSQL schema and migrations
  docs/                 shared API contract + development plan
  .vscode/              start/typecheck tasks
  AGENTS.md / CLAUDE.md
  Client-Scope.txt
```

Client has authorized development to start, per Muzahid (28 December). Detailed scope, payment and final acceptance still need written confirmation. Current shell is an editable native frontend foundation, not a finished AI app. Chat, actual login, memory, local recording and AI providers will be implemented in milestones. No real account or AI provider is connected. Don't send real personal information or keys to the mock.

## First development step
Implement onboarding/sign-in interface and session plumbing in mobile/src/screens and mobile/src/hooks. Claude implements /v1/register and /v1/login with secure password hashing and session revocation. Verify sign-in and unauthorized errors end-to-end before adding the text chat flow.

## Checks
`cd mobile && npm run typecheck && npm test`
`npm run build:web` and `npm run verify:android` bundle the current workspace. A physical Android install is a separate test.
