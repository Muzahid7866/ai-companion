# Companion Android integration handoff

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

Flag profile editing, password recovery and notification endpoints as separate scope decisions. They are not part of contract 0.2.
