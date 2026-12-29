# API

Node 24, Express and TypeScript server for contract 0.2 (`docs/api.md`). Claude.ai owns this folder.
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

| Working | Not built yet |
|---|---|
| `POST /v1/register`, `POST /v1/login`, `DELETE /v1/session`, `DELETE /v1/me` | Real AI and speech providers |
| `POST /v1/chat`, `GET /v1/messages`, `DELETE /v1/messages` (mock AI only) | Persona names and styles (client question 5) |
| `POST /v1/memories`, `GET /v1/memories?q=`, `DELETE /v1/memories/{id}` | |
| `POST /v1/voice` (mock speech only) | |

- `src/providers/ai` and `src/providers/speech` have the provider interfaces and mocks only. Chat
  replies are fixed `[Demo]` lines, voice notes get a fixed `[Demo transcript]` and one sample MP3.
  There is no real AI or speech yet; `AI_PROVIDER` and `SPEECH_PROVIDER` accept only `mock`
  and `mock-down`, which fails every call so you can show an outage. Restart the server to switch.
- `mock.mjs` is the old chat fixture. It also uses port 3000, so do not run both at once.

## Behaviour to know

- Login attempts are counted in memory per email and IP. Counts reset on restart and are not shared
  between processes. A successful login clears them.
- Behind a reverse proxy every client would share one IP. Configure Express `trust proxy` before hosting.
- Chat sends the provider the persona, the new text, that persona's last 10 messages and the one
  selected note. Both messages are saved in one transaction, only after the provider answers.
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
- Each user gets `PROVIDER_DAILY_LIMIT` chat or voice requests per UTC day (default 200, a
  placeholder until the client sets a cap), then `429 LIMIT`. Requests the provider fails do not
  count. Counts are in memory, like the login limit.
- Note search (`q`) is a literal, case-insensitive substring; `%` and `_` are plain characters.
  A blank `q` lists every note. A malformed note id in the path returns `404`, like a missing one.
- Unexpected failures return `500 INTERNAL` (contract 0.2). `503 PROVIDER_DOWN` is only for AI and speech providers.
- Request bodies, passwords and tokens are never logged. Error logs omit the message for that reason.
