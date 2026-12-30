# Companion Android integration handoff

## New request from Muzahid — profile and customer administration

Work only in companion-api. The Android UI and local demo now implement the following proposed extension to contract 0.2. Please prepare a separate reviewed API revision and database migration. Keep existing login, register, DELETE /me, chat, voice and note contracts compatible. Do not change mobile or run migrations against live data. Use the existing session middleware. No paid provider calls are needed.

### Required routes

All paths have the /v1 prefix. Return JSON with Cache-Control no-store. All endpoints require a valid bearer session. Derive the caller and role on the server for every request.

| Method and path | Body or parameters | Response |
| --- | --- | --- |
| GET /me | None | 200 Profile |
| PUT /me | Details | 200 updated Profile |
| GET /admin/customers | Optional q and offset (default 0) | 200 {items:Entry[],total,matching,offset} |
| POST /admin/customers | Details plus email | 201 manual Entry |
| PUT /admin/customers/{id} | Details | 200 updated Entry |

Details contains exactly four strings, name, phone, city and language. Trim all fields. Empty strings clear optional fields. Name and city accept up to 80 Unicode code points. Phone is optional, allows a leading plus, spaces, parentheses and hyphens and must contain 7–15 digits when supplied. Language is English, Hindi or Hinglish. It is a profile preference only. Profile = Details plus id (UUID), email, createdAt (UTC ISO) and role (customer or admin). Entry = Details plus id, email, createdAt and source (registered or manual). Use a stable, unambiguous UUID for each record.

1. Every existing and new login should have one profile with blank optional fields and English by default. GET /me and PUT /me always address the caller. Registration cannot set role. Use existing email and registration time. Cascade profile deletion on account removal.
2. Admin listing includes all non-admin customer accounts and manual contacts. Exclude administrators. Return 20 entries per page, newest first with deterministic ID tie-breaking. total counts all records, matching counts all filtered records before pagination. Search q (up to 100 characters) as a literal case-insensitive substring of name, email, phone or city. Use parameterized SQL and redact search strings from logs.
3. Only admins can create manual contacts. Require name and email. Reject duplicate normalized email at creation, including existing accounts. A contact has no password, login, session or invitation. Never automatically grant a later registrant access to a manual contact by matching email. Keep records separate pending a future verified linking policy. Distinguish manual contact retention from account deletion and document how operators handle removal requests.
4. Admin edits may change Details only on manual contacts or customer profiles. A manual name cannot be blank. Reject attempts to change id, email, role, source, timestamps or an administrator. No role management or deletion from the directory. Never expose chat, notes, recordings, password hashes, secrets or tokens in responses or logs.
5. Provision the initial admin through a server-only operator command targeting a verified existing account. Provide instructions for granting and revoking admin access and invalidate stale privileges. Do not seed demo credentials into production. Audit admin writes with actor ID, action, target ID and time without logging customer details.
6. Keep the existing error envelope. Use 400 INVALID_INPUT, 401 UNAUTHORIZED, 403 FORBIDDEN (admin access denied), 404 NOT_FOUND (unavailable target), 409 EMAIL_TAKEN, 429 LIMIT, 500 INTERNAL. Preserve 403 WRONG_PASSWORD for DELETE /me. New 403 errors must not end a valid session.

### Acceptance and handoff

Run isolated integration tests with two customers, one admin and over 20 directory records. Test direct API calls that bypass the UI, role escalation attempts, invalid fields, duplicate concurrent creates, pagination, literal search, separate identities, account deletion and persistence across restart. Confirm admin edits appear after the customer reloads Profile. Include migration and rollback notes, exact non-secret local origin, test results and local commit IDs. Do not push or merge.

Mobile reference files are src/services/profile.ts, src/services/api.ts, fixture/auth.mts and src/services/profile.test.mts. The demo is in-memory and is not evidence of production readiness.

## Earlier integration checks

Please work in the companion-api checkout only. Keep mobile unchanged. Read your current docs/api.md (0.2), provider configuration and tests first. The mobile branch still contains an older contract copy. Do not merge, push, expose credentials or change shared contracts without review.

## Existing work to verify

The mobile client uses /v1 and Bearer sessions. Express, PostgreSQL, OpenAI, Sarvam and daily allowances already exist. Your README records individual provider checks. Please verify the current environment before proposing new code.

1. Confirm the local API origin without /v1, database migration status, provider modes, and effective quotas. Share only non-secret values. Confirm which database is safe for synthetic users. Keep mock mode explicit. Never automatically switch to a paid provider.
2. Run backend typecheck and tests against an isolated test database. Verify registration, login, wrong-password account deletion (403 WRONG_PASSWORD with session kept), logout and revoked-token 401. Verify another user cannot read notes or history or reuse a memoryId.
3. Test both personas, Hinglish messages, one explicitly selected note, separate chat histories and note deletion. Check chat and notes after restarting the API. Verify account deletion cascades on synthetic data only.
4. Test POST /v1/voice with multipart audio/mp4, persona and optional memoryId. Verify 30-second and 5 MiB boundaries, transcript, MP3 playback payload, 429 and 503 handling, no partial messages and no retained audio. Verify the server deadline remains below the mobile 20-second timeout.
5. Confirm the text-only safety response when speech synthesis fails. The current mobile client accepts a complete 201 Turn with audioBase64 equal to the empty string and hides playback. Propose documenting this exception in the shared contract and add a regression test if missing. Keep ordinary provider failures distinct.
6. For the USB test, use the actual API port and an authorized synthetic account. The mobile fixture on port 3001 has separate accounts. Coordinate with Muzahid for a single live text and voice test only after consent and a spending cap are confirmed. Keep keys on the server and out of chat, screenshots and logs.

## Please return

- Non-secret origin, provider modes and migration status
- Tests run, outcomes and any remaining integration failures
- Confirmed cost controls, retention behavior and open pilot decisions
- Changed paths and local commit IDs, if any

Profile and admin work is now requested above. Password recovery and notifications remain separate scope decisions.
