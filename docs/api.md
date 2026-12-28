# Contract 0.1 • pending review
Prefix /v1. JSON unless stated. UUID ids, UTC ISO timestamps, nonblank trimmed strings, reject unknown fields. Success 200 except where specified. Authorization Bearer opaque token required except register and login. Session expires after 24 hours. Scope every query to session owner. Return 404 for another owner's resource.

| Method and path | Input | Output |
|---|---|---|
|POST /register|{email,password} password 12–128 characters|201 {token,expiresAt}|
|POST /login|same|{token,expiresAt}|
|DELETE /session|none|204 revoke current|
|DELETE /me|{password} recheck before removal|204 cascade|
|POST /chat|{persona,text,memoryId?}|201 Turn|
|GET /messages|query persona|{items:Message[]} latest 50 ascending|
|DELETE /messages|query persona|204 remove all for persona|
|POST /memories|{text} up to 500 characters|201 Note|
|GET /memories|optional query q, literal case-insensitive substring|{items:Note[]} newest first, all matches|
|DELETE /memories/{id}|none|204|
|POST /voice|multipart audio (audio/mp4, max 5 MiB and 30 seconds), persona, optional memoryId|201 Turn plus audioBase64 (MP3)|

Persona is companion or coach. Message = {id,role,text,createdAt}, role user or assistant. Turn = {user:Message,assistant:Message}. Note = {id,text,createdAt}. User text or transcript up to 2000 characters. Voice returns transcript as user.text. Save both messages atomically after provider success. Never persist audio. Include only the selected owned note and current persona's last 10 messages in model context. Deleting notes does not erase prior chat copies. Inform users before provider processing.

Errors = {error:{code,message}}. Map 400 INVALID_INPUT, 401 UNAUTHORIZED, 404 NOT_FOUND, 409 EMAIL_TAKEN, 413 TOO_LARGE, 429 LIMIT, 503 PROVIDER_DOWN. Do not auto-retry writes. Hash passwords with Argon2id and store only session token digests. Enforce login throttling and provider budget before live use.
