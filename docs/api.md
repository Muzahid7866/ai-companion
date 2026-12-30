# Contract 0.6 • pending review
Prefix /v1. JSON unless stated. UUID ids, UTC ISO timestamps, nonblank trimmed strings, reject unknown fields. Success 200 except where specified. Authorization Bearer opaque token required except register and login. Session expires after 24 hours. Scope every query to session owner. Return 404 for another owner's resource.

| Method and path | Input | Output |
|---|---|---|
|POST /register|{email,password} password 12–128 characters|201 {token,expiresAt}|
|POST /login|same|{token,expiresAt}|
|DELETE /session|none|204 revoke current|
|GET /me|none|Profile|
|PUT /me|Details (all four fields)|Profile|
|DELETE /me|{password} recheck before removal|204 cascade; wrong password 403 WRONG_PASSWORD, session kept|
|POST /chat|{persona,text,memoryId?,goalId?}|201 Turn|
|POST /chat/stream|same as POST /chat|200 application/x-ndjson, see Streaming|
|GET /messages|query persona, optional before (message id)|{items:Message[],hasMore} latest 50 ascending; with before, the 50 just before that message|
|GET /messages/search|query q and/or starred=true, optional persona|{items:FoundMessage[]} newest first, at most 50|
|PATCH /messages/{id}|{starred?,feedback?}|Message|
|DELETE /messages/{id}|none|204|
|DELETE /messages|query persona|204 remove all for persona|
|POST /memories|{text,category?,pinned?} text up to 500 characters|201 Note|
|PATCH /memories/{id}|{text?,category?,pinned?}|Note|
|GET /memories|optional query q, literal case-insensitive substring; optional category|{items:Note[]} pinned first, then newest first, all matches|
|DELETE /memories/{id}|none|204|
|POST /voice|multipart audio (audio/mp4, max 5 MiB and 30 seconds), persona, optional memoryId, optional goalId|201 Turn plus audioBase64 (MP3)|
|PUT /moods/{day}|{mood,note?}|{entry:Mood,support}|
|GET /moods|query from, to (at most 366 days)|{items:Mood[]} newest first|
|GET /moods/summary|query day (the user's local today)|MoodSummary|
|DELETE /moods/{day}|none|204|
|POST /goals|{title,details?,targetDate?,steps?:string[]}|201 Goal|
|GET /goals|optional query status|{items:Goal[]} active first, then newest first|
|PATCH /goals/{id}|{title?,details?,targetDate?,status?}|Goal|
|DELETE /goals/{id}|none|204|
|POST /goals/{id}/steps|{text}|201 Goal|
|PATCH /goals/{id}/steps/{stepId}|{text?,done?}|Goal|
|DELETE /goals/{id}/steps/{stepId}|none|200 Goal|
|GET /habits|query day (the user's local today)|{items:Habit[]} oldest first|
|POST /habits|{title,icon?}|201 HabitInfo|
|PATCH /habits/{id}|{title?,icon?}|HabitInfo|
|DELETE /habits/{id}|none|204, with its done days|
|PUT /habits/{id}/days/{day}|none|204 done; again changes nothing|
|DELETE /habits/{id}/days/{day}|none|204 not done; again changes nothing|
|POST /focus|{day,minutes}|201 FocusSession|
|GET /focus|query from, to (at most 366 days)|{items:FocusSession[]} newest first|
|GET /focus/summary|query day (the user's local today)|FocusSummary|
|DELETE /focus/{id}|none|204|
|GET /review|query day (the user's local today), optional offset|Review|
|GET /settings|none|Settings|
|PUT /settings|Settings (all three fields)|Settings|
|GET /usage|none|Usage|
|GET /me/export|none|Export|
|PUT /me/password|{currentPassword,newPassword}|204, signs out every other device; wrong password 403 WRONG_PASSWORD|
|GET /sessions|none|{items:Session[]} newest first|
|DELETE /sessions|none|204 revoke all except current|
|DELETE /sessions/{id}|none|204 revoke that one|

Persona is companion or coach. Message = {id,role,text,createdAt,starred,feedback}, role user or assistant, feedback up, down or null (only assistant messages can get feedback, otherwise 400). FoundMessage = Message plus persona. Turn = {user:Message,assistant:Message,suggestion?:string}. Note = {id,text,createdAt,category,pinned}, category general (default), personal, work, study, home or ideas. Details = {name,phone,city,language}. Profile = Details plus {id,email,createdAt,role}. name and city are up to 80 characters without control characters. phone allows a leading plus, spaces, parentheses and hyphens, with 7–15 digits. An empty name, phone or city means not set. language is English, Hindi or Hinglish (default English) and is only a stored preference. role is always customer in 0.6. User text or transcript up to 2000 characters. Voice returns transcript as user.text. Save both messages atomically after provider success. Never persist audio. One exception to a complete voice reply: when the transcript gets the fixed crisis-helpline reply and speech synthesis fails, the answer is still 201 with audioBase64 "" (empty), and the app shows the text without playback. Any other speech failure is 503 PROVIDER_DOWN and saves nothing. Include only the selected owned note, the selected owned goal with its steps, the reply settings and current persona's last 10 messages in model context. Changing or deleting notes and goals does not erase prior chat copies. Inform users before provider processing.

Every PATCH needs at least one field; a missing field stays as it is.

Moods: day and all dates are YYYY-MM-DD. day is the user's local date; it can be up to 30 days back and one day ahead of UTC. mood is a whole number from 1 (very bad) to 5 (very good). note is up to 1000 characters, default "". There is one check-in a day and saving again replaces it. Mood = {day,mood,note,updatedAt}. support is null, or the fixed crisis-helpline text when the note sounds like suicide or self-harm; the app must show it. MoodSummary = {day,streak,total,average7,average30,counts30}: streak is days in a row up to day, or up to the day before when day has no check-in; averages have one decimal and are null without check-ins; counts30 has five numbers, for mood 1 to 5. Moods are never sent to the AI provider.

Goals: title up to 120 characters, details up to 500, targetDate a date or null, status active, done or archived, each step up to 200 characters. Up to 100 goals per user and 20 steps per goal, then 429 LIMIT. Goal = {id,title,details,status,targetDate,createdAt,completedAt,steps}, Step = {id,text,done}. completedAt is set while the status is done. There are no reminders. A goal goes to the AI provider only with a message that carries its goalId, and the app's AI notice must say so before it sends one.

Habits: title up to 60 characters, icon star (default), water, walk, exercise, read, study, sleep or calm. Up to 30 habits, then 429 LIMIT. HabitInfo = {id,title,icon,createdAt}. Habit = HabitInfo plus {streak,best,total,week}: streak is days in a row up to day, or up to the day before when day is not done yet; best is the longest streak; week is seven booleans, oldest first, ending with day. Only days up to day count. A done day follows the same date rule as a mood: up to 30 days back and one day ahead of UTC.

Focus: the app sends a session after it is finished. minutes is a whole number from 1 to 180, day follows the date rule above, and one day holds at most 1440 minutes, then 429 LIMIT. FocusSession = {id,day,minutes,createdAt}. FocusSummary = {day,streak,totalMinutes,totalSessions,week}: week is the minutes of seven days, oldest first, ending with day.

Review = {from,to,current,previous}: current is the seven days up to day, previous the seven before. Each is {moodAverage,checkIns,habitsDone,focusMinutes,goalsDone,notesSaved,messagesSent}; moodAverage has one decimal and is null without check-ins. offset is the user's minutes ahead of UTC, -840 to 840, default 0 (India is 330; it is the opposite sign of JavaScript getTimezoneOffset). Goals finished are goals that are still done. Deleted items do not count. Habits, focus and the review are never sent to the AI provider.

Settings = {replyLength: short|medium|long, replyLanguage: auto|English|Hindi|Hinglish, replyTone: gentle|balanced|direct}, default short, auto, balanced. They change the wording asked from the AI model, not the fixed crisis reply. A voice reply is medium at most. They are separate from language in Profile. Usage = {chatCalls:{used,limit},voiceSeconds:{used,limit},resetsAt}, for the current UTC day. Export = {exportedAt,profile,settings,messages:FoundMessage[],notes,moods,goals,habits,focus}, oldest message first; each habit is a HabitInfo with days, its done days newest first. Session = {id,createdAt,expiresAt,current}; device names are not stored.

Suggestion: suggestion is present only when the AI thinks one fact from the user's message is worth keeping. It is up to 500 characters. The app asks the user, and saves it with POST /memories only if they agree. The server never saves it, does not store it with the messages, and leaves it out when a saved note already contains it. It is never sent with the fixed crisis reply. It comes from the same AI call as the reply, so nothing extra is sent to the provider or counted.

Streaming: POST /chat/stream answers with one JSON object per line. {type:"text",text} adds a piece to the reply; there may be none. Then exactly one last line: {type:"done",turn:Turn} or {type:"error",error:{code,message}}. The turn holds the final text, so the app replaces what it showed. A failure before the first line is an ordinary error with its own status, and after it the status is already 200. A failed or cut-off reply is not saved. If the app disconnects, the server still finishes and saves the turn, so check the history before sending again. Limits, the 15 second deadline and the error codes are those of POST /chat.

Errors = {error:{code,message}}. Map 400 INVALID_INPUT, 401 UNAUTHORIZED (missing, invalid or expired session; wrong login credentials), 403 WRONG_PASSWORD (only DELETE /me and PUT /me/password, the session stays valid), 404 NOT_FOUND, 409 EMAIL_TAKEN, 413 TOO_LARGE, 429 LIMIT, 500 INTERNAL (unexpected server failure such as the database), 503 PROVIDER_DOWN (AI or speech provider only). Do not auto-retry writes. Hash passwords with Argon2id and store only session token digests. Enforce login throttling and provider budget before live use.

Changes in 0.6: habits, focus sessions and the weekly review, and habits and focus in the export. Nothing else changed, so a 0.5 client that ignores unknown fields keeps working.

Changes in 0.5: POST /chat/stream, and the optional suggestion in a Turn (also for voice). Nothing else changed, so a 0.4 client that ignores unknown fields keeps working.

Changes in 0.4: message paging, search, star, feedback and single delete; note edit, category and pin; moods; goals; reply settings; usage; export; password change; session list. All fields added to 0.3 answers are extra ones and all new inputs are optional, so a 0.3 client that ignores unknown fields keeps working. DELETE /me and PUT /me/password share a limit on wrong passwords and then return 429 LIMIT.

Changes in 0.3: GET /me and PUT /me added. Nothing else changed, so a 0.2 client keeps working. The admin customer directory proposed in mobile/CLAUDE-BACKEND.md is not part of the contract; it waits for the client's written approval.

Changes in 0.2: DELETE /me answers a wrong password with 403 WRONG_PASSWORD instead of 401, so the app keeps the user signed in. Unexpected server failures return 500 INTERNAL instead of 503 PROVIDER_DOWN.
