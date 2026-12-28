# Delivery plan • provisional
Ownership: ChatGPT/Codex designs and implements mobile/; Claude.ai implements api/ and db/. Muzahid coordinates merge and contract review.

Day 0 — Start authorized development with a shared VS Code workspace. Collect remaining numbered answers, resolve gaps and publish signed scope, API and schema versions together. Record the usage cap and who can authorize changes. Estimate six working weeks after approval subject to device and provider access. Re-estimate live calls separately.

| Week | Feature | Test and client demo |
|---|---|---|
|1|Sign-in|Register, reject bad password, sign out and replay revoked token.|
|2|Text chat|Send Hinglish text, reopen history, verify another user sees nothing. Show a provider outage.|
|3|Saved notes|Save keys location, restart, search, delete, repeat search. Confirm chat deletion separately.|
|4|Personas|Switch coaching style, confirm separate transcripts and explicit shared note selection.|
|5|Voice notes|Record and replay a reply. Test denied microphone, 31 seconds, quota and timeout.|
|6|Pilot handover|Install clean Android build, run full demo, delete account and check dependent rows. Deliver agreed source and setup notes.|

Each Friday capture build ID, test evidence, client feedback and written acceptance or fixes. Record new requests separately with cost and date impact.

Pre-approval demo — Use only fictional data and a clearly labeled local mock. Choose Companion or Career Coach, send a Hinglish message, explicitly save “Keys in the top drawer”, reopen, find and delete the note. No backend integration, paid API, or installation claim until tested.

Local workflow — Start with node api/mock.mjs and run node --test api/mock.test.mjs separately. The fixture only demonstrates a chat exchange. No database, keys or domain needed. Android emulator host alias is 10.0.2.2. For physical Android use adb reverse tcp:3000 tcp:3000 over USB and device localhost. Use fake data only. For a real pilot configure HTTPS, server secrets, provider consent, deletion rules and usage limits first. No hosting purchase included.
