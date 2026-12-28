# Companion mobile · Week 1

Use Node 24. Expo SDK 56 targets Android. All commands run from mobile/.
Only account access is wired. Chat and Memory remain previews.

## Local development fixture

Use fictional credentials only. The fixture listens on loopback, keeps accounts
and sessions in memory and discards them on shutdown. It has no provider or
database connection. Port 3001 on local HTTP origins identifies fixture mode
in the app. Reserve this port for the fixture.

1. Run `npm ci` and copy `.env.example` to `.env` if no local configuration exists.
2. Run `node fixture/auth.mts` and leave it running.
3. In another terminal run `npm start` and open in an SDK 56 compatible Android client.
   The example uses the Android emulator host alias. For a USB device run
   `adb reverse tcp:3001 tcp:3001` and set the origin to `http://127.0.0.1:3001`.
4. Register, reopen the app with the fixture still running and check Profile.
   Sign out. Try an incorrect password of valid length, then sign in again.
   Cancel a deletion, then confirm with the correct password and check that
   the deleted account can no longer sign in.

For backend integration set EXPO_PUBLIC_API_BASE_URL to the API origin only
and restart Expo. The adapter adds /v1. Use HTTPS outside local development.
The app restores an unexpired SecureStore session for the same origin.
There is no session lookup endpoint in v0.1, so server revocation or a fixture
restart is detected on the next protected request. A protected 401 signs
the user out, including when deletion fails password verification.
A network error leaves the session in place until expiry or a successful
retry initiated by the user.

## Verification

- `npm run typecheck` checks the app, tests and fixture.
- `npm test` runs adapter and session tests with synthetic data and a temporary
  loopback fixture. Includes revoked-token replay and account isolation.
- `npm run verify:android` exports the Android bundle with Hermes.
  `npm run verify:android -- --no-bytecode` checks Android JavaScript bundling
  alone when the native Hermes compiler is unavailable.
