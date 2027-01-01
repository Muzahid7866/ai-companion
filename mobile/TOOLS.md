# Companion Tools pilot

Open Home and choose **Tools → View all**. The first four tools also have Home shortcuts.
Use the back arrow to go from a tool to the directory and again to Home.

| Tool | What you can do |
| --- | --- |
| Agenda | See late goals, seven local calendar dates, later deadlines and undated goals. Check off steps or open a goal. Only active goals appear. |
| Library | Search notes, goal titles, details, steps and both chats. Filter by source. Each chat returns up to 50 matches. Use Draft as note to review a message in Memory. |
| Journal | Fill in daily reflections, gratitude, decisions, weekly reviews, meeting notes, a brain dump or one good thing. Saved entries go to Memory. |
| Breathe | Choose 1, 2, 3 or 5 minutes with 3 or 5 seconds per phase. Leaving the screen ends the exercise. |
| Goal kits | Edit one of six checklists and choose an optional deadline. Create the goal to save it to your account. |
| Prompts | Choose Companion or Career Coach and English or Hinglish. Each of the 12 prompts opens an editable draft. Sending still requires a tap. |
| Focus plan | Enter available time, session length and break length. Start one focus timer on Home. Breaks and subsequent sessions are manual. |
| Decisions | Open the journal form for reasons for and against a decision and a next step. |
| Favorites | Browse pinned notes and starred chat messages. Pin in Memory or star in Chat. |
| Meetings | Open the journal form for decisions, action owners and follow-up dates. |

## Storage and privacy

Journal answers are held in the signed-in session until saved, sign-out or app restart.
Each saved entry includes headings and date within the 500-character note limit.
Goals and notes use the existing account API. Search reads these records and chat history.
The timer tools do not schedule notifications.

## Run on Android

This debug-signed pilot APK needs the local API. With one authorized device connected,
run `adb reverse tcp:3000 tcp:3000` for the laptop API using contract 0.6.

For a fictional demo, run `npm.cmd run fixture` from `companion/mobile` and map
`adb reverse tcp:3000 tcp:3001`. The app badge still says Pilot. The fixture uses
sample replies and forgets all accounts on shutdown. Remap to port 3000 to return
to the laptop API. Never enter real account details into a fixture.
