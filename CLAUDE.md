# AI Companion • draft 0.1 — handoff updated 28 Dec 2026
Read docs/CONTEXT.md first (decisions, branches, status, open items), then Client-Scope.txt, docs/plan.md, docs/api.md and db/schema.sql. Muzahid reports that the client authorized work to start on 28 Dec. Build the agreed frontend/backend foundation; detailed scope, payment, paid integrations and delivery dates still require written confirmation.

## Shared task prompt
Pick the current weekly feature from docs/plan.md. State the acceptance case and paths you own. Check git status and the approved contract version. Implement only your part, exercise success, failure and account isolation where applicable. Report changed paths, commands, results and open dependencies. Never mark a mock as a working integration.

## Ownership
- ChatGPT/Codex owns mobile/ (Expo React Native, TypeScript), UI/UX design, UI fixtures, API client and device tests.
- Claude.ai owns api/ (Node 24, Express, TypeScript), db/ (PostgreSQL 16), auth, server-side AI/voice integrations and server tests.
- Muzahid coordinates merges. Use separate branches and worktrees. Propose contract changes in a separate review with version, migration and fixture changes. Merge shared changes first. Keep both instruction files identical.
- Each folder owns its package lock. Use strict types, parameterized SQL, validated inputs and small tested modules. No keys in mobile, Git or logs. No logging request bodies, tokens, voice or chat. Use synthetic test data.

## Contract summary
/v1 JSON over HTTP on loopback for mocks. See docs/api.md for exact fields. Bearer sessions protect /me, /chat, /messages, /memories and /voice. Never accept an owner ID from the client. Use separate server adapters for mock and paid providers. No automatic fallback to paid calls.
