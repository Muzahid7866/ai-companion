# Using openapi.yaml in the app

`openapi.yaml` is contract 0.4 in a form that tools can read. `api.md` stays the source of truth. If a screen needs something neither file has, change the contract first, in its own pull request.

**Types.** From `docs/`, run `npx -p typescript@5 -p openapi-typescript openapi-typescript openapi.yaml -o types.ts`. Use the output to check `mobile/src/types/contract.ts`, or to replace it.

**Mock server.** Run `npx @stoplight/prism-cli mock openapi.yaml` from `docs/`. It returns the examples at `http://127.0.0.1:4010`, without the `/v1` prefix, so the current app client can't point at it directly. For the app itself, use the fixture on port 3001 or the real API on port 3000.

**Rules that are easy to miss**
- Branch on `error.code`. 401 outside sign-in means clear the token and show sign-in. 403 `WRONG_PASSWORD` keeps the user signed in.
- 429 `LIMIT` has three meanings: wrong passwords on sign-in and password screens, the daily allowance on chat and voice, and too many goals or steps on goals.
- The server stops waiting for the AI after 15 seconds, so keep the app's timeout at 20. After a 503 nothing was saved, so keep the user's text in the box. After a timeout in the app, reload the messages before offering to send again, because the reply may have been saved.
- Never retry a write automatically.
- `GET /messages` is oldest first. For older messages, pass the first message's ID as `before` while `hasMore` is true. Keep the server's order, because both messages of a turn can have the same time.
- `PUT` needs every field. `PATCH` needs at least one.
- `DELETE /goals/{id}/steps/{stepId}` returns 200 with the goal. Every other delete returns 204.
- Mood days use the phone's local date, not UTC.
- Always show the crisis text: a chat reply, a voice reply with an empty `audioBase64`, or `support` on a mood.
- Tell the user before the first message goes to the AI, and mention goals before sending `goalId`.

## Assumptions the client still has to confirm

The numbers are the questions in `Client-Scope.txt`. No answers are recorded yet.

| Question | The contract assumes | If the answer is different |
|---|---|---|
| 1 | Adults only, with no age field at sign-up | Add an age confirmation to `POST /register` |
| 2 | A local server and a test build | A public launch needs HTTPS hosting and an in-app way to report AI replies, which [Google Play requires](https://support.google.com/googleplay/android-developer/answer/13985936). Thumbs-down feedback is only stored for the user, so it isn't a report |
| 4 | Email and password. No email check, and no way to reset a forgotten password | Add OTP or reset endpoints |
| 5 | Two personas, `companion` and `coach`, in English, Hindi and Hinglish | New names need only app and prompt changes. A third persona changes the `Persona` values and the database |
| 6 | Recordings up to 30 seconds | Live audio is a separate design |
| 7 | Users save notes themselves, and both personas share them | Automatic memory is Phase 2 |
| 8 | Chats and notes stay until deleted, and audio is never stored | Automatic expiry needs a server job, and a field if the user sets it |
| 9 | 100 AI replies and 300 voice seconds a day per user | A setting on the server. The contract stays the same |

Moods, goals, export and the other 0.4 additions go beyond the Phase 1 proposal. The client needs to approve their cost and timeline too.
