# Companion Android pilot

Expo SDK 56, React Native 0.85, strict TypeScript. Android ID `com.scolex.companion`.
The local development fixture is an in-memory demo. Use fictional details only.
There is no live generation, speech recognition or external provider call in this demo.

## Start on Windows

Use Node 24, Android SDK platform tools and a running Android emulator.
From `companion/mobile` in PowerShell run

```powershell
npm.cmd ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run fixture
```

Leave that terminal open. In a second terminal in the same folder run

```powershell
adb reverse tcp:8081 tcp:8081
node --dns-result-order=ipv4first node_modules/expo/bin/cli start --localhost --go --max-workers 1
```

Open `exp://127.0.0.1:8081` in an SDK 56 compatible Expo Go client.
The emulator reaches the fixture at `http://10.0.2.2:3001`. On a USB phone
run `adb reverse tcp:3001 tcp:3001`, use `http://127.0.0.1:3001` in .env
and restart Metro. Reserve local HTTP port 3001 for the fixture banner.
Port 8081 is for Metro. Only the phone and the local computer are needed.

Stop both terminals with Ctrl+C. Stopping the fixture erases all demo data.
Restarting the app while the fixture stays running preserves notes and chat.
A valid SecureStore session is scoped to its origin. A fixture restart invalidates
it on the next protected call. No refresh token or automatic write retries.
After a timeout, check history before resending. A protected 401 signs you out.
Contract 0.2 returns 403 WRONG_PASSWORD for a failed deletion password check.
The fixture and client keep the session active so you can try again.

## Pilot app that opens without Metro

`scripts\build-pilot.cmd` builds a release APK with the app code inside. Add
`all` to include the x86-64 emulator. It talks to the real API on port 3000 of
the laptop, so the backend must be running and the phone connected by USB.

```powershell
scripts\build-pilot.cmd
adb -d install -r android/app/build/outputs/apk/release/app-release.apk
adb -d reverse tcp:3000 tcp:3000
```

Repeat the last command after reconnecting USB. Without the server the app
still opens, but shows connection errors. Plain HTTP is allowed only to
127.0.0.1. For a hosted server set `COMPANION_API_ORIGIN` to its HTTPS origin
before building. The APK is signed with the debug key, so it can't go on Google
Play. Code changes need a new build; use the debug app with Metro to develop.

## App lock and daily reminder

Both are in Profile, off by default and stored on this phone only. App lock uses
the phone's fingerprint, face or PIN, at launch and after 30 seconds away. The
Android recent-apps preview is not hidden. The reminder is a local notification
without personal text, up to an hour late; signing out cancels it. Both need native code, so a debug
app built before 30 December must be rebuilt.

## Local demo coverage

The in-memory fixture supports profile, mood summaries, goals and steps, selected
goal context, note categories and pins, message history and search, feedback,
settings, usage, password changes, sessions and account export. Settings are
saved but sample replies are scripted. Use the fictional mood note `/support`
to preview the support notice. No safety assessment runs in the fixture.
Habits, focus sessions and the weekly review also work in the fixture. A server older
than contract 0.6 hides the habits card and the timer works without saving.
Demo limits reset at UTC midnight (100 text calls and 600 voice seconds).

Contract 0.5 replies appear word by word. Start a message with "Yaad rakhna" or
"Remember" to see the offer to save a note; the mock backend does the same.
Restart an older fixture to get both.

## Isolated profile and admin demo on Android

Use fictional records only. The Companion Demo app uses its own Android ID
`com.scolex.companion.demo`, its own secure storage and ports 3011 and 8091.
Keep the regular pilot and its server running. On Windows run these commands
from mobile in separate terminals after installing dependencies.

1. Run `npm.cmd run demo:admin`. Choose a temporary password when prompted.
   The admin login is `admin@example.test`. This demo loads two synthetic
   records and loses all edits and accounts when its server stops.
2. Run `npm.cmd run demo:metro`. This ignores the pilot's .env files.
3. Use the supplied ARM64 Companion Demo APK, or build it with
   `scripts\build-emulator.cmd demo`. The build script shares the debug
   output path with other native builds, so check which APK you install.

```powershell
adb -d reverse tcp:3011 tcp:3011
adb -d reverse tcp:8091 tcp:8091
adb -d install -r android/app/build/outputs/apk/debug/app-debug.apk
adb -d shell am start -n com.scolex.companion.demo/com.scolex.companion.MainActivity
```

Repeat the reverse commands after reconnecting USB. Open Profile → Admin ·
Customers. Search for a name, expand the result, edit and save. Add customer
creates a contact without a password or login. Sign out and register a separate
fictional customer to test self-service editing. A matching email alone never
links a contact to a login. The directory excludes administrators and private
conversations. Contract 0.4 supports customer profiles. Admin access remains
a demo extension. See CLAUDE-BACKEND.md for the proposed endpoints.

For an x86-64 emulator, run steps 1 and 2 above, then run these commands
from mobile/ with one emulator running. Save any phone APK first because
Gradle reuses the same debug output path.

```powershell
scripts\build-emulator.cmd demo emulator
adb -e install -r android/app/build/outputs/apk/debug/app-debug.apk
adb -e reverse tcp:3011 tcp:3011
adb -e reverse tcp:8091 tcp:8091
adb -e shell am start -n com.scolex.companion.demo/com.scolex.companion.MainActivity
```

## ARM64 phone over USB

Use the Companion debug app for SDK 56 when the installed Expo Go version
does not match. Start the fixture once and keep it running during testing.
Set EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:3001 in .env.local for USB.
This file overrides .env. For the emulator switch it back to 10.0.2.2.
Run the following in a second terminal.

```powershell
$env:NODE_OPTIONS='--dns-result-order=ipv4first'
npm.cmd start -- --localhost --port 8083 --max-workers 2
```

With a single authorized USB phone attached, run in another terminal.
Repeat the reverse commands whenever the cable reconnects. The phone APK
expects Metro on device port 8082, forwarded here to laptop port 8083.

```powershell
adb -d reverse tcp:3001 tcp:3001
adb -d reverse tcp:8082 tcp:8083
adb -d reverse tcp:8083 tcp:8083
adb -d shell am start -n com.scolex.companion/.MainActivity
```

For a new installation first run `scripts\build-emulator.cmd phone`
and `adb -d install android/app/build/outputs/apk/debug/app-debug.apk`.
Both builds use the same output path. The debug APK needs Metro for JS.

## Device walkthrough

Drafts stay in memory only while signed in. Switch tabs and personas to
check separate drafts. Tap a suggested prompt to edit it before sending.
Use the bookmark on a chat bubble to copy text into a note draft. Review
and shorten it to 500 characters or less before tapping Save note.
Play a recording before sending and use Android Back to test discard
confirmation. Switching away from Chat clears a one-time attachment.

1. Register with a fictional email and a 12–128 character password. Restart
   the app and open Profile. Sign out, try a wrong password, then sign back in.
2. Open Companion, send “Aaj kya karun?” and reopen Chat. Send `/outage`
   and `/quota` to see error handling. `/timeout` takes about 20 seconds.
   Verify the failed turns are absent. Only the latest 50 messages are shown.
3. In Memory save “Keys in the top drawer”. Restart the app, search for
   “KEYS”, open Career Coach, tap Add a note, then Use once. Ask “Where?”
   Check that the next message has no attachment. Switch back to Companion
   and check its separate history. Deleting notes leaves prior chat copies.
   Clearing one chat leaves notes and the other chat unchanged.
4. Tap Voice note. Deny microphone access and check text still works.
   Use Open app settings to grant access. Record, stop, play and choose
   Record again. Cancel once to keep the clip, then confirm to replace it and
   send. The recorder stops just before 30 seconds. The fixture checks the
   MP4 header and size, returns a fixed sample transcript and an offline
   spoken MP3 sample. Tap Play reply, then return to chat. Only text remains
   in history. The microphone file uses temporary app cache and is removed
   after sending or leaving the recorder. No background recording is enabled.
5. To simulate voice failures, set `$env:FIXTURE_FAULT='quota'`, `'timeout'`
   or `'outage'` before starting the fixture. Register a fresh fictional
   account after each restart. Remove the variable to resume normal replies.
6. Sign out and register another account. Check both histories and Memory are
   empty. In Profile, cancel deletion once, then confirm with the correct
   password. Verify login fails for that account and the first is unaffected.

## Build and handover

Run `npm.cmd run test:backend` from mobile for an isolated compatibility
check. It requires the sibling companion-api checkout with its API dependencies
installed, Docker running locally and postgres:16 cached. It starts a disposable
PostgreSQL instance with an in-memory data directory, applies the sibling SQL
migrations and runs the mobile adapter against Express on loopback. The
providers are explicitly mocked. An ai/mock-down error during this check is
the expected outage test. No .env file or existing database is used.

Mobile requests have one 20-second deadline including body parsing. A timeout
or invalid success response leaves a write unconfirmed. Reload before resending.
The adapter checks response shapes and status codes before updating local state.

- `npm.cmd run typecheck` checks app, fixture and tests.
- `npm.cmd test` runs integration and unit tests on temporary loopback ports.
- `npm.cmd run verify:js` exports Android JavaScript to dist.
- `npm.cmd run verify:android` additionally requires an approved Hermes compiler.
- `npm.cmd run build:debug` uses JDK 17, Android SDK, Gradle and NDK to build
  and install on a connected development device. A debug build needs Metro.
  For a clean test use a fresh emulator. Keep existing user data intact.
  The debug APK path is android/app/build/outputs/apk/debug/app-debug.apk
  after a successful build. An x86_64 build only runs on compatible emulators.

### Windows emulator APK

With the fixture running, start Metro in a second PowerShell window from
the mobile folder. For the native debug app use these commands instead of
the Expo Go commands above.

```powershell
$env:EXPO_NO_DOTENV='1'
$env:EXPO_PUBLIC_API_BASE_URL='http://10.0.2.2:3001'
node node_modules/expo/bin/cli start --localhost --max-workers 1
```

In another terminal, run the following with one x86_64 emulator attached.
Skip the build command if you already have the debug APK and use its path
in the install command. This build needs both Metro and the fixture.

```powershell
.\scripts\build-emulator.cmd
adb reverse tcp:8081 tcp:8081
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.scolex.companion/.MainActivity
```

The script temporarily maps an unused R: drive to .expo/native to keep
Windows CMake paths short. It generates android/ if missing. Keep R: free
until Gradle exits. The APK is for local testing only.

For a separately approved backend use EXPO_PUBLIC_API_BASE_URL with an HTTPS
origin only. The adapter appends /v1. Never include keys in public variables.
Before a real pilot, confirm the reviewed API version, voice multipart field names, privacy terms,
provider limits, retention and deletion rules. Recheck account isolation,
session revocation, and database cascades on the actual backend. Obtain
client acceptance on the target phone. The fixture cannot verify those items.
