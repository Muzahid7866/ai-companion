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
| `POST /v1/register`, `POST /v1/login`, `DELETE /v1/session`, `DELETE /v1/me` | `/voice` |
| `POST /v1/chat`, `GET /v1/messages`, `DELETE /v1/messages` (mock AI only) | |
| `POST /v1/memories`, `GET /v1/memories?q=`, `DELETE /v1/memories/{id}` | |

- `src/providers/ai` has the provider interface and a mock only. Chat replies are fixed `[Demo]`
  lines; there is no real AI yet. `AI_PROVIDER` accepts only `mock`.
- `mock.mjs` is the old chat fixture. It also uses port 3000, so do not run both at once.

## Behaviour to know

- Login attempts are counted in memory per email and IP. Counts reset on restart and are not shared
  between processes. A successful login clears them.
- Behind a reverse proxy every client would share one IP. Configure Express `trust proxy` before hosting.
- Chat sends the provider the persona, the new text, that persona's last 10 messages and the one
  selected note. Both messages are saved in one transaction, only after the provider answers.
- A provider error, an empty reply or no reply within 30 seconds returns `503 PROVIDER_DOWN` and
  saves nothing. The call is not retried. There is no per-user provider budget yet; add one before
  connecting a paid provider.
- Note search (`q`) is a literal, case-insensitive substring; `%` and `_` are plain characters.
  A blank `q` lists every note. A malformed note id in the path returns `404`, like a missing one.
- Unexpected failures return `500 INTERNAL` (contract 0.2). `503 PROVIDER_DOWN` is only for AI and speech providers.
- Request bodies, passwords and tokens are never logged. Error logs omit the message for that reason.
