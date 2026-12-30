# Project context — read this first

Last updated 30 Dec 2026. Keep it short and current: when a decision or status changes, edit this file in the same commit.

## What this is
Companion: an Android AI companion app for a freelance client. Phase 1 is a local-laptop pilot (see `Client-Scope.txt`): email + password sign-in, two personas (Companion and Career Coach), English/Hinglish text chat, 30-second voice notes, and notes the user saves and deletes themselves.

## Where things are
Read only the files for your task; there is no need to scan the whole project.

| Need | File |
|---|---|
| API paths, fields, error codes | `docs/api.md` |
| Routes and middleware | `api/src/app.ts`, `api/src/routes/`, `api/src/middleware/` |
| Chat and voice flow, deadline, limits | `api/src/services/chat.ts`, `api/src/db/usage.ts` |
| Moods, goals, settings, export | `api/src/services/moods.ts`, `goals.ts`, `account.ts` in the same folder |
| OpenAI, Sarvam, prompts, mocks | `api/src/providers/` |
| Settings | `api/src/config/env.ts`, `api/.env.example` |
| Tables | `db/schema.sql` (current), `db/migrations/` |
| App shell and tabs | `mobile/App.tsx` |
| Log in and sign up | `mobile/src/screens/Welcome.tsx` |
| Home, chat, notes | `mobile/src/screens/Workspace.tsx` |
| Voice recording and playback | `mobile/src/components/Voice.tsx` |
| Profile, delete account | `mobile/src/screens/Account.tsx` |
| API client and session | `mobile/src/services/api.ts`, `mobile/src/services/session.ts`, `mobile/src/hooks/useSession.ts` |

Checks: `npm run typecheck` and `npm test` in `api/` and in `mobile/`; `npm run test:backend` in `mobile/` runs the app's client against the real API code.

## Decisions
- **Contract:** `docs/api.md` is the source of truth. Muzahid chose this Phase 1 contract on 28 Dec over a larger MVP draft (OTP login, automatic memory, streaming, subscriptions), which is now Phase 2. Current version: **0.6**.
- **Contract 0.2 changes (merged in PR #1):** `DELETE /v1/me` with a wrong password returns `403 WRONG_PASSWORD` and the session stays valid. Unexpected server failures return `500 INTERNAL`. `503 PROVIDER_DOWN` is only for AI and speech providers.
- **Contract 0.3 (29 Dec, approved by Muzahid):** `GET /v1/me` and `PUT /v1/me` for name, phone, city and language. The admin directory is held until the client approves it in writing.
- **Contract 0.4 (29 Dec, features chosen by Claude at Muzahid's request):** mood check-ins, goals, note edit/pin/category, message paging/search/star/feedback, reply settings, usage, export, password change and session list. Backend first; Codex builds the screens. These go beyond the client's Phase 1 estimate, so agree cost and timeline in writing before promising them. Moods never go to the AI; a goal goes only when the user attaches it, and the AI notice in the app must mention goals before `goalId` is used.
- **Contract 0.5 (30 Dec, asked for by Muzahid):** `POST /v1/chat/stream` shows the reply while it is written, and a Turn can carry a `suggestion`, one fact the app offers to save as a note. It uses the same AI call as the reply and nothing is saved without a tap. Tested with the mock provider only; the OpenAI stream is tested against recorded event shapes, not live.
- **Contract 0.6 (30 Dec, features chosen by Claude at Muzahid's request):** habits with streaks, saved focus sessions and a weekly review counted by the database. No AI calls. Also beyond the Phase 1 estimate. Needs migration `005`.
- **Mobile-only additions (30 Dec):** app lock, daily reminder and a release APK that opens without Metro (`mobile/scripts/build-pilot.cmd`). Lock, reminder, streaming and suggestions are beyond the Phase 1 estimate, so agree cost and timeline with the client in writing.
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
| 5 | Voice notes | Backend done (PR #7): `POST /v1/voice` with a mock speech provider, 30 s / 5 MiB checks, per-user daily limits (100 AI replies and 300 voice seconds, placeholders until question 9) |
| 6 | Pilot handover | Backend done (PR #8): `docs/pilot-setup.md` and an end-to-end demo test. Android build and device test are Codex's and Muzahid's |

**After Week 6 (29 Dec, branch `backend-hardening`):** broken voice uploads no longer stop the server; one 15 s deadline covers all provider work; fixed crisis-helpline reply; limits stored in the database; OpenAI text and Sarvam speech adapters, both checked live and off by default.

## Open items
1. The client has not answered the 11 questions in `Client-Scope.txt`. Until they do, assume: adults only, local server + Android test build, email + password login, English + Hinglish, 30-second tap-to-record voice, user-saved notes shared by both personas, mock AI and speech providers until funded accounts exist.
2. Contract question not decided yet: should register carry an age confirmation field?
3. Migrations up to `005` are written and applied to the local `companion_dev`. Sarvam's training opt-out is not confirmed, so real speech stays off.
4. `mobile/app.json` uses `com.scolex.companion`. If the app ships under the client's name, change it before the first Play Store upload; it can't change afterwards.
5. `mobile/.env.example` points to the development fixture on port 3001. The real API runs on port 3000.
6. The app has an admin-directory screen that the API does not support. It only opens for role `admin`, which the API never returns. The proposal is in `mobile/CLAUDE-BACKEND.md`. `Client-Scope.txt` lists an admin dashboard as outside the estimate, so it waits for the client's written approval.

## Working on Windows
- In PowerShell, run `npm.cmd` instead of `npm` if scripts are blocked.
- Full pilot setup and demo script: `docs/pilot-setup.md`. Details in `db/README.md` and `api/README.md`. Tests create and empty a separate `companion_test` database.

## Phase 2 (outside the current scope)
OTP login, automatic memory with vector search, subscriptions and admin panel, public hosting and Play Store launch, real-time voice and video calls, password vault, iOS. Each needs written cost and timeline approval from the client.
