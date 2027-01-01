# Companion Android pilot · 1 January 2027

## Current build with the Alpine UI

`Companion-Pilot.apk` is a debug-signed ARM64 and x86-64 pilot. SHA-256
`7157D90D88B2BC50C696C07058A5B12FB43EFEF3199B11DEA9E4F78A970AADC5`.
It bundles the app but requires the local API. For a fictional demo only,
run `npm.cmd run fixture` from mobile and `adb reverse tcp:3000 tcp:3001`
with one Android device connected. The UI still says Pilot. Tell testers that
the responses are samples. Restarting the fixture removes all demo accounts.
To reconnect to the laptop API, run `adb reverse tcp:3000 tcp:3000`.

The new UI uses an original AI-generated mountain landscape on sign-in,
Home, Goals, Memory, Profile and weekly progress. The focus timer, voice
shortcut, quick drafts and conversation list use the premium Home layout.

TypeScript, 50 mobile tests, the isolated Express/PostgreSQL 16 integration
test with mock providers, web export, Android assembly, APK v2 signature
verification and a fresh API 37 emulator installation passed.

| Current emulator checks | Result with the in-memory fixture |
|---|---|
| Sign-in | Signed in with a synthetic account and resumed the session after a cold restart. |
| Chat and personas | Cancelled consent and resent the retained Hinglish draft. The selected note appeared on one turn. The attachment cleared and Career Coach opened with a separate empty history. |
| Memory | Saved “Keys in the top drawer”, restarted, found it by “drawer”, attached it to Companion, deleted it and saw no matching results. |
| Voice | Dismissing the permission prompt showed recovery options. A one-time grant allowed recording. Automatic stop produced a 28-second clip. Recorded again, sent it and saw the mock transcript and playback advance to 3 of 5 seconds. |
| Handover | Deleted the disposable account and confirmed return to login. At 320 × 640 dp and 140% font scale, scrolling exposed both login and sign-up. |

Android System UI briefly stopped responding at startup and recovered after
Wait. The emulator had audio disabled. Physical microphone and audible playback,
TalkBack, full reduced-motion behavior, the remaining device cases below and
client acceptance are still open. The earlier phone install used the older APK.

## Previous build and scope

The 28 December MVP PDF defines six milestones for a local Android pilot.
The mobile checkout documents 0.4, the sibling API checkout implements 0.6,
and the PDF describes the earlier 0.1 baseline. Keep the matching 0.6 API
and its migrations together for this build. Contract approval is still open.

TypeScript, 50 mobile tests, the backend integration test and the web export passed.
The ARM64 and x86-64 APK passed signature verification. On the API 37 emulator
it updated an existing install, launched cold and remained in the foreground
without a recorded crash. The main app on the connected ARM64 phone was
updated in place. Its installed APK hash matched the build. The original
install timestamp was retained. The Demo package was left unchanged.
USB port 3000 was mapped and the local messages endpoint rejected an
unauthenticated request with HTTP 401.

### Previous APK retest on 1 January 2027

The existing pilot APK passed a fresh install on a temporary API 37 emulator
at 1080 × 2400 and 420 dpi. Its SHA-256 was
`85511E8A3879400ADFBBAB2BF45F04089BD2A2487363800BAE6FF0D1DEEF09ED`.
Android System UI stopped responding once during startup and recovered after
selecting Wait. Login, registration, Home and the Profile sign-out control
were visually checked. The registration button stayed visible above the keyboard.

The emulator used `adb reverse tcp:3000 tcp:3001` with the in-memory mobile
fixture. These checks cover client behavior only. TypeScript and all 50 mobile
tests passed again. The remaining device checks are listed below.

## Original acceptance checklist

| Milestone | Implemented and checked in code or automated tests | Device acceptance |
|---|---|---|
| 1. Sign-in | Email and password, Unicode length hint, SecureStore, login failure, session revocation and wrong deletion password | Passed on the emulator with the fixture. A newly registered account returned to Home after a force-stop and cold launch. After sign-out, Back opened the launcher. Warm and cold launches both showed login. |
| 2. Text | English and Hinglish, character count, consent, history, provider outage and account isolation | Cancel consent and check the draft. Send once, reopen the app and compare history. |
| 3. Memory | Save, reopen via a new session, search, delete and repeat search. Existing chat copies remain. | Save “Keys in the top drawer”, restart and search for “drawer”. Delete the note and repeat. |
| 4. Personas | Companion and Career Coach histories are separate. Attachments apply to one turn. Clearing one chat preserves the other. | Attach a note, send, then check the next message has no attachment. The latest note preview lasts only in the current chat view. |
| 5. Voice | Permission handling, 30-second cap, multipart upload, transcript, playback and cleanup. Automated checks cover mock audio, overlength, quota and outage. | Deny permission first. Then grant it, record to the limit, discard, record again, send and replay. Check cleanup on device. |
| 6. Handover | Mobile tests and isolated Express/PostgreSQL integration. Account removal checks owned rows, goal steps and habit days while retaining a second user's note. | Check small screens, large text, reduced motion, TalkBack, keyboard overlap and deletion of a disposable pilot account. |

## Run the pilot

1. Follow the matching backend checkout's API and database setup instructions. Use a local pilot database and mock AI and speech. Keep credentials outside the mobile project.
2. From the mobile folder run `npm.cmd run typecheck`, `npm.cmd test` and `npm.cmd run test:backend`. The last command uses Docker, the local postgres:16 image and the sibling companion-api checkout. It creates a disposable database.
3. Run `scripts\build-pilot.cmd all` to package both ARM64 and x86-64. See [the USB setup](README.md#pilot-app-that-opens-without-metro). The debug-signed pilot APK contains the JS bundle. It still needs the laptop API on port 3000. For an emulator use `adb -e reverse tcp:3000 tcp:3000`.
4. Exercise the device column in order. Use only test data. Never delete a real account during acceptance.

## Decisions before release

Confirm the client scope, age confirmation flow, package ownership and provider budget.
Live AI, speech recognition and synthesis need separate verification with approved providers.
Public hosting, Play distribution, billing, OTP, automatic memory and real-time calls are outside this pilot.
The demo directory does not establish production admin access.
