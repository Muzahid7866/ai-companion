# Project context — read this first

Last updated 28 Dec 2026. Keep it short and current: when a decision or status changes, edit this file in the same commit.

## What this is
Companion: an Android AI companion app for a freelance client. Phase 1 is a local-laptop pilot (see `Client-Scope.txt`): email + password sign-in, two personas (Companion and Career Coach), English/Hinglish text chat, 30-second voice notes, and notes the user saves and deletes themselves.

## Decisions
- **Contract:** `docs/api.md` is the source of truth. Muzahid chose this Phase 1 contract on 28 Dec over a larger MVP draft (OTP login, automatic memory, streaming, subscriptions), which is now Phase 2. Current version: **0.2**.
- **Contract 0.2 changes (merged in PR #1):** `DELETE /v1/me` with a wrong password returns `403 WRONG_PASSWORD` and the session stays valid. Unexpected server failures return `500 INTERNAL`. `503 PROVIDER_DOWN` is only for AI and speech providers.
- **Ownership:** Codex owns `mobile/`. Claude owns `api/` and `db/`. `docs/` is shared; a contract change goes in its own PR with a version bump and matching changes on both sides. Muzahid reviews and merges.
- **Stack:** Expo SDK 56 + TypeScript (mobile); Node 24 + Express 5 + TypeScript run directly by Node, zod, pg, argon2 (api); PostgreSQL 16 in Docker with numbered SQL migrations (db). No ORM.
- **Security rules:** owner id only from the session; Argon2id passwords; store only SHA-256 token digests; mobile keeps the token in `expo-secure-store`; never log bodies, passwords, tokens, chat or voice; only `.env.example` files in Git.

## Repository and branches
- GitHub: `Muzahid7866/ai-companion` (private).
- `main`: has Week 1 and contract 0.2 (PR #2 merged `mobile` into it on 28 Dec).
- `mobile`: Codex's working branch for `mobile/`. Commit only your own folders.
- One branch and pull request per week for the backend (`week2-text-chat`, `week3-saved-notes`, …). Muzahid approved on 28 Dec that Claude merges them once CI is green.
- `api`: created from the starter and not used yet.
- Do not push or merge without Muzahid's OK.
- **CI:** `.github/workflows/ci.yml` runs on every pull request and on `main`: API typecheck + tests against a throwaway PostgreSQL 16, and mobile typecheck + tests. A PR should be green before merge.

## Status
| Week | Feature | State |
|---|---|---|
| 1 | Sign-in | Done: register, login, sign out, delete account; API tests passed 28/28, mobile tests 7/7 |
| 2 | Text chat | Backend done (PR #3): `POST /v1/chat`, `GET`/`DELETE /v1/messages` with the mock AI provider. Mobile already calls these routes |
| 3 | Saved notes | Backend done (PR #5): `POST`/`GET /v1/memories`, `DELETE /v1/memories/{id}`. Mobile already calls these routes |
| 4 | Personas | Backend done: separate transcripts, shared notes, explicit note selection (tests in `api/test/personas.test.ts`). Persona names and styles wait on client question 5; the mock gives fixed replies |
| 5 | Voice notes | Backend done (PR #7): `POST /v1/voice` with a mock speech provider, 30 s / 5 MiB checks, per-user daily limit (`PROVIDER_DAILY_LIMIT`, placeholder 200 until question 9) |
| 6 | Pilot handover | Backend in review (`week6-pilot-handover`): `docs/pilot-setup.md` and an end-to-end demo test. Android build and device test are Codex's and Muzahid's |

## Open items
1. The client has not answered the 11 questions in `Client-Scope.txt`. Until they do, assume: adults only, local server + Android test build, email + password login, English + Hinglish, 30-second tap-to-record voice, user-saved notes shared by both personas, mock AI and speech providers until funded accounts exist.
2. Contract questions not decided yet: should register carry an age confirmation field, and is a `GET /v1/me` profile endpoint needed?
3. Proposed migration `002` (not applied, needs review): `created_at` on users and sessions, a `usage_daily` table for the provider budget, and clearer index names (`messages_owner_persona_seq`, `memories_owner_created`).
4. `mobile/app.json` uses `com.scolex.companion`. If the app ships under the client's name, change it before the first Play Store upload; it can't change afterwards.
5. `mobile/.env.example` points to the development fixture on port 3001. The real API runs on port 3000.

## Working on Windows
- In PowerShell, run `npm.cmd` instead of `npm` if scripts are blocked.
- Full pilot setup and demo script: `docs/pilot-setup.md`. Details in `db/README.md` and `api/README.md`. Tests create and empty a separate `companion_test` database.

## Phase 2 (outside the current scope)
OTP login, automatic memory with vector search, streaming replies, subscriptions and admin panel, public hosting and Play Store launch, real-time voice and video calls, biometric lock, password vault, iOS. Each needs written cost and timeline approval from the client.
