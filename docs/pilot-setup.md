# Pilot setup and demo (Week 6)

How to run the Phase 1 pilot on one Windows laptop with an Android phone or emulator.
Backend part written by Claude; the Android build steps belong to `mobile/README.md` (Codex).
Everything runs locally. AI and speech are **mocks**: replies are marked `[Demo]`.

## 1. Install once
- Node 24 (nodejs.org) and Docker Desktop.
- In PowerShell use `npm.cmd` if `npm` is blocked by the execution policy.

## 2. Database
```powershell
cd db
Copy-Item .env.example .env      # choose your own POSTGRES_PASSWORD
npm.cmd ci
npm.cmd run up
npm.cmd run migrate
```

## 3. API (port 3000)
```powershell
cd ..\api
Copy-Item .env.example .env      # put the same password in DATABASE_URL
npm.cmd ci
npm.cmd test                     # optional: uses a separate companion_test database
npm.cmd start                    # http://127.0.0.1:3000/v1
```
Leave it running. It only listens on 127.0.0.1.

## 4. Point the app at the API
In `mobile/.env` set `EXPO_PUBLIC_API_BASE_URL` to the API origin, without `/v1`:
- Android emulator: `http://10.0.2.2:3000`
- Phone over USB: run `adb reverse tcp:3000 tcp:3000`, then use `http://127.0.0.1:3000`

Port 3001 is the mobile fixture, not the real API. Restart Expo after changing `.env`.

## 5. Demo script
Use fictional data only.
1. Register with an email and a password of 12+ characters. Sign out, try a wrong password, sign in.
2. Choose Companion and send a Hinglish message. Reopen the app: the chat is still there.
3. Switch to Career Coach: it has its own, empty chat.
4. Send a voice note (up to 30 seconds). The transcript and a spoken reply come back.
5. Save the note "Keys in the top drawer". Reopen the app, search "keys", attach it to a message, delete it, search again.
6. Clear one persona's chat: the other chat and the notes stay.
7. Delete the account with the password. A wrong password keeps you signed in (`403`).

`api/test/pilot.test.ts` runs the same flow automatically and checks that deleting the account
removes its sessions, messages and notes.

## What the pilot does not have yet
- Real AI and speech are built but off by default (`AI_PROVIDER=openai`, `SPEECH_PROVIDER=sarvam` in `api/.env`). Regular use needs funded provider accounts and the client's OK on cost (question 9).
- Persona names and styles: client question 5.
- The daily limits per user (`DAILY_CHAT_LIMIT_PER_USER` 100 replies, `DAILY_VOICE_SECONDS_PER_USER` 300 seconds) are placeholders.
- HTTPS, hosting and Play Store: Phase 2.
