# Contract 0.3 • pending review
Prefix /v1. JSON unless stated. UUID ids, UTC ISO timestamps, nonblank trimmed strings, reject unknown fields. Success 200 except where specified. Authorization Bearer opaque token required except register and login. Session expires after 24 hours. Scope every query to session owner. Return 404 for another owner's resource.

| Method and path | Input | Output |
|---|---|---|
|POST /register|{email,password} password 12–128 characters|201 {token,expiresAt}|
|POST /login|same|{token,expiresAt}|
|DELETE /session|none|204 revoke current|
|GET /me|none|Profile|
|PUT /me|Details (all four fields)|Profile|
|DELETE /me|{password} recheck before removal|204 cascade; wrong password 403 WRONG_PASSWORD, session kept|
|POST /chat|{persona,text,memoryId?}|201 Turn|
|GET /messages|query persona|{items:Message[]} latest 50 ascending|
|DELETE /messages|query persona|204 remove all for persona|
|POST /memories|{text} up to 500 characters|201 Note|
|GET /memories|optional query q, literal case-insensitive substring|{items:Note[]} newest first, all matches|
|DELETE /memories/{id}|none|204|
|POST /voice|multipart audio (audio/mp4, max 5 MiB and 30 seconds), persona, optional memoryId|201 Turn plus audioBase64 (MP3)|

Persona is companion or coach. Message = {id,role,text,createdAt}, role user or assistant. Turn = {user:Message,assistant:Message}. Note = {id,text,createdAt}. Details = {name,phone,city,language}. Profile = Details plus {id,email,createdAt,role}. name and city are up to 80 characters without control characters. phone allows a leading plus, spaces, parentheses and hyphens, with 7–15 digits. An empty name, phone or city means not set. language is English, Hindi or Hinglish (default English) and is only a stored preference. role is always customer in 0.3. User text or transcript up to 2000 characters. Voice returns transcript as user.text. Save both messages atomically after provider success. Never persist audio. One exception to a complete voice reply: when the transcript gets the fixed crisis-helpline reply and speech synthesis fails, the answer is still 201 with audioBase64 "" (empty), and the app shows the text without playback. Any other speech failure is 503 PROVIDER_DOWN and saves nothing. Include only the selected owned note and current persona's last 10 messages in model context. Deleting notes does not erase prior chat copies. Inform users before provider processing.

Errors = {error:{code,message}}. Map 400 INVALID_INPUT, 401 UNAUTHORIZED (missing, invalid or expired session; wrong login credentials), 403 WRONG_PASSWORD (only DELETE /me, the session stays valid), 404 NOT_FOUND, 409 EMAIL_TAKEN, 413 TOO_LARGE, 429 LIMIT, 500 INTERNAL (unexpected server failure such as the database), 503 PROVIDER_DOWN (AI or speech provider only). Do not auto-retry writes. Hash passwords with Argon2id and store only session token digests. Enforce login throttling and provider budget before live use.

Changes in 0.3: GET /me and PUT /me added. Nothing else changed, so a 0.2 client keeps working. The admin customer directory proposed in mobile/CLAUDE-BACKEND.md is not part of 0.3; it waits for the client's written approval.

Changes in 0.2: DELETE /me answers a wrong password with 403 WRONG_PASSWORD instead of 401, so the app keeps the user signed in. Unexpected server failures return 500 INTERNAL instead of 503 PROVIDER_DOWN.
