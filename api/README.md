# API

Node 24, Express and TypeScript server for contract 0.4 (`docs/api.md`). Claude.ai owns this folder.
Node runs the TypeScript directly, so there is no build step.

## Setup

Start and migrate the database first (see `db/README.md`). Then from `api/`:

```sh
cp .env.example .env   # put the db/.env password in DATABASE_URL
npm ci
npm start              # http://127.0.0.1:3000/v1
```

| Command | Effect |
|---|---|
| `npm start` | Run the server. It exits if the environment is invalid. |
| `npm run dev` | Run it and restart on changes. |
| `npm run typecheck` | Strict TypeScript check. |
| `npm test` | All tests, including the old mock's. |

Tests need PostgreSQL running and `npm ci` done in `db/`. They create and **empty** a separate
database, `companion_test`; set `TEST_DATABASE_URL` to use another one ending in `_test`.
Test files run one at a time because each one resets that database.

## Status

| Working | Not finished |
|---|---|
| `POST /v1/register`, `POST /v1/login`, `DELETE /v1/session`, `GET`/`PUT`/`DELETE /v1/me`, `PUT /v1/me/password`, `/v1/sessions`, `GET /v1/me/export` | Real speech (Sarvam): works live with synthetic recordings, not yet from a phone |
| `POST /v1/chat`, `GET`/`DELETE /v1/messages`, `/v1/messages/search`, `/v1/messages/{id}` (mock AI by default) | Real AI (OpenAI): works live with synthetic messages, not yet from the app |
| `POST`/`GET /v1/memories`, `PATCH`/`DELETE /v1/memories/{id}` | Persona wording: provisional (client question 5) |
| `POST /v1/voice` (mock speech only) | |
| `/v1/moods`, `/v1/goals`, `/v1/settings`, `/v1/usage` | Screens in the app |

- By default nothing is paid. Chat replies are fixed `[Demo]` lines; voice notes get a fixed
  `[Demo transcript]` and one sample MP3.
- `AI_PROVIDER` is `mock`, `mock-down` (fails every call, to show an outage) or `openai`.
  `SPEECH_PROVIDER` is `mock`, `mock-down` or `sarvam`. Restart the server to switch.
- **`AI_PROVIDER=openai` is paid** and needs `OPENAI_API_KEY` in `.env`. Its tests use a fake server;
  it was also checked live on 29 Dec 2026 with synthetic messages (gpt-6-luna, 1 to 4 seconds a reply). It sends `store: false`. Nothing switches to it
  automatically, and setting a key alone does not turn it on. The mobile app must show its
  "sent to an outside AI service" notice before real users.
- **`SPEECH_PROVIDER=sarvam` is paid** and needs `SARVAM_API_KEY`. It was chosen for Hindi and Hinglish
  because OpenAI's MP3 endpoint (`/v1/audio/speech`) shuts down on 6 January 2027. Checked live on
  29 Dec 2026 with synthetic Hinglish and English recordings; `npm run try:sarvam` repeats a small check. Transcripts come back in Latin letters. Only the first 2,500 characters of a reply are
  spoken; the full text is still shown.
- **Privacy:** by default Sarvam may use submitted content to train its models and keeps it for
  30 days (policy of 29 July 2026). Opt out in the Sarvam account before sending any real recording.
- Persona instructions are in `src/providers/ai/prompts.ts`.
- `mock.mjs` is the old chat fixture. It also uses port 3000, so do not run both at once.

## Behaviour to know

- Login attempts are counted in memory per email and IP. Counts reset on restart and are not shared
  between processes. A successful login clears them. Changing the password and deleting the account
  share a second count per account, with the same limits.
- Behind a reverse proxy every client would share one IP. Configure Express `trust proxy` before hosting.
- Chat sends the provider the persona, the new text, that persona's last 10 messages, the reply
  settings and the one selected note and goal. Moods are never sent. Both messages are saved in one transaction, only after the provider answers.
- A provider error, an empty reply or more than 15 seconds of provider work in one request returns
  `503 PROVIDER_DOWN` and saves nothing. The call is not retried. Keep this limit below the app's own
  20 seconds, or the server saves turns the app has already reported as failed.
- A message that sounds like suicide or self-harm (English, Hinglish or Hindi) gets a fixed reply with
  the Tele-MANAS helpline, 14416, instead of a model reply. It works during an AI outage and after the
  daily limit; a voice note still has to be transcribed first. If speech fails, `audioBase64` is empty
  and the text still arrives. `src/lib/crisis.ts` is a phrase list and misses indirect wording, so
  have it reviewed before real users.
- Chat, notes and searches containing a NUL character get `400`. If the account is deleted while a
  reply is pending, the request gets `401` and saves nothing.
- `POST /v1/voice` takes multipart `persona`, optional `memoryId` and one `audio` file
  (`audio/mp4`, at most 5 MiB and 30 seconds by its MP4 header). Over 5 MiB is `413`, over 30
  seconds or unreadable is `400`. The audio goes only to the speech provider and is never stored;
  the transcript and the reply are saved like a chat turn.
- Each user gets `DAILY_CHAT_LIMIT_PER_USER` AI calls (default 100; a voice note is one too) and
  `DAILY_VOICE_SECONDS_PER_USER` of recordings (default 300) per UTC day, then `429 LIMIT`. Both are
  placeholders until the client sets a cap. Calls the provider fails are given back. Counts are in the
  `usage_daily` table, so a restart does not reset them.
- Expired sessions are deleted at startup and every hour.
- Note search (`q`) is a literal, case-insensitive substring; `%` and `_` are plain characters.
  A blank `q` lists every note. A malformed note id in the path returns `404`, like a missing one.
- Unexpected failures return `500 INTERNAL` (contract 0.2). `503 PROVIDER_DOWN` is only for AI and speech providers.
- Request bodies, passwords and tokens are never logged. Error logs omit the message for that reason.
