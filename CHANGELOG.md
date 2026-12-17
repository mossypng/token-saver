# token-saver changelog

## 0.16.3 (17/12/2026)
The cause of old chats differing, found by 0.16.2's trace, is fixed, and the trace is removed.
- What the trace showed (17/12/2026, six old chats and this one): the desktop app runs two copies of the mod behind a chat. One starts in the background for each recent chat when the app opens, the other when the chat is opened, and that one draws the band. Both start with no surface named (`surface` null) and as not interactive.
- Fix: a session with no surface named now counts as one with a band, so the cache guard asks the band to redraw whenever the cache state changes. Why: upstream redrew only for a surface named terminal or desktop, so in the desktop app the band never heard that a chat had gone cold. It showed "cold" only when it happened to draw after the resume event, which is why the same chat showed the Cache line in one round and not the next. Only the phone app and VS Code, known to have no band, still get the status entry.
- Fix: the "resuming cold" line is checked against the store, which both copies share, so it is said once per chat (a second time only after 10 minutes). 0.16.1's check worked only within one copy.
- Removed: the trace. Its records are deleted from the store at the next session start.
- Not covered by tests (the tests do not stage the app's two copies or a missing surface); check by opening old chats. 58 tests.

## 0.16.2 (17/12/2026)
A temporary trace, to find why old chats still differ after 0.16.1. Why: with 0.16.1 the usage figures matched in every chat, but the Cache line showed in some cold chats and not others, one chat showed no band, and the "resuming cold" line still came twice in some chats, though 0.16.1 stops a second line within one running copy of the mod. That points to two copies of the mod behind one chat, or the resume event arriving in a way the code does not expect; the code alone cannot say which.
- New: each running copy of the mod keeps a short record in its own store (`trace:<copy>`): the session start, the resume event's fields and the state it met, whether it seeded the cache state or gave up, and each change in what the band draws (its rows, the cache state, a survey). At most 60 entries a copy; records older than a day are removed. It stays on this PC, sends nothing and asks nothing of Claude. To be removed once the cause is found.

## 0.16.1 (17/12/2026)
Fixes for old chats looking different from each other after installing 0.16.0 (screenshots of 17/12/2026: one cold chat with all four lines, two with no Cache line, one with no band at all, a repeated "resuming cold" line, and different Week and 5-hour figures side by side).
- Fix: an opened cold chat shows its Cache line straight away. Why: the cache guard learns the chat is cold from the resume event, after the band has first drawn, and did not ask for a redraw, so "cold" showed only once something else redrew the band.
- Fix: the "resuming cold" line is said once per chat (it showed twice in the desktop app).
- Fix: the band always listens for its clock. Why: a draw that left early (while the app shows a survey) read nothing, so nothing redrew the band, which is the likely cause of a chat with no band at all. Not confirmed: the app keeps no log of it.
- Fix: open chats take on a newer usage reading saved by another chat (`pace-1` now carries the time it was taken; `storedPaceAt`). Why: each chat kept the first reading it got, so chats side by side showed different figures for the same account. A reading stored before 0.16.1 has no time and is only used by a chat that has none.
- Fix: after an app restart, a resumed chat is called "may be cold" only if its transcript file was last written an hour or more ago. Why: the desktop app resumes a chat with no time of its last reply, and the guard measured from the chat's first launch, so this chat was warned minutes after its last reply. A failed read keeps the old behaviour.
- Tests: a stored reading carries its time; a newer stored reading replaces an open chat's, an older one does not. 58 in all. The redraw, the once-only line and the transcript time are not covered by tests (they run in the resume event, which the tests do not stage); check them by opening old chats.

## 0.16.0 (17/12/2026)
Fixes from the independent review of 17/12/2026. Why: the review found the mod's own savings figure (under 10k tokens) was small against the week's use, that most use was rereading long conversations, and that two promises in the README were not kept.
- Fix: the input router never condenses figures. Spreadsheets and bank exports (`.csv`, `.tsv`, `.xls`, `.xlsx`, `.xlsm`, `.ods`, `.numbers`, `.ofx`, `.qfx`, `.qif`, `.qbo`), and any file whose own name speaks of money (account, balance, bank, budget, statement, transaction, invoice, tax, super, portfolio and the like), are now always passed through whole. Why: the README promised "figures about money are never condensed", but only connector names were checked, so a bank export `.csv` could reach Haiku and come back as notes. Only the file's name is read, not its folders.
- New: PowerShell output is tidied like Bash output. Why: on Windows most commands run in PowerShell, which the tidier never saw. The switch is renamed **Shell output tidier**; its key (`bash`) and savings row are unchanged, so settings and totals carry over.
- Change: the effort optimiser keeps full effort for a question about merging, pushing, committing, publishing, releasing, shipping, overwriting, reverting, safety or risk (`RISKY_ACT`), and for one with the mod's other risky words. Why: "Is this safe to push?" is short and plain, but the answer matters. Checked first: changing effort does not cost a cache rewrite on Opus 5.5 (a 250k-token session in the logs kept reading ~250k from cache across medium, low and medium).
- Change: the Context warning comes earlier: at 150k tokens (was 250k), or 100k when the week is ahead of pace (was 150k). Why: in the review, turns above 150k carried 65-81% of the week's use. 100k as the normal mark was rejected: it would show on most turns and stop being noticed.
- Fix: the input router's savings figure is net. Each Haiku call's cost comes off what its notes spared (`haikuCost`: input plus five times output, at about a fifth of the session model's rate, `HAIKU_SHARE`; an estimate from relative prices), a call whose notes went unused counts as a cost, and when Claude reads the full text after all (a whole read again, or the same connector call again) the credit is taken back. Taking back or counting a cost is not another use of the router. Why: the figure counted the raw text less the notes and nothing else, so it could only flatter.
- Tests: money files and folders, PowerShell tidying, risky questions, Haiku costing, and a net saving taken back on a full re-read; older tests moved to the new marks and to a non-money file name. 58 in all.

## 0.15.1 (17/12/2026)
- Fix: a chat left open now picks up a usage reading another chat saved. Why: seen after installing 0.15.0, old chats showed the gear alone or the Cache line alone, with no Week or 5-hour lines. No reply had finished under 0.15.0 yet, so no reading was stored (`pace-1`), and a chat read the stored reading only once, when it opened. Now, while a chat has no reading of its own, each tick of the band's clock (at most a minute apart) looks at the stored one again (`adoptStoredPace`). It is a local read of the mod's own store; nothing is asked of Claude.
- Tests: an opened chat with nothing stored shows usage within a minute of another chat storing a reading; and a guard that showing and running the band and pane (session start, a turn's end, an hour of clock ticks with the cache going cold, both surfaces) makes no model call, no fork and no token count. The only model calls in the mod are the input router's (while its switch is on) and keepwarm's pings (only once armed). 54 in all.

## 0.15.0 (17/12/2026)
cache-tax is folded in: the cold-send guard, `/keepwarm` and `/cache-tax` are now part of token-saver, and the band shows the cache state. Why: both mods are about using fewer tokens, and two bands above the prompt were one too many.
- New: `hooks/cache-tax.ts` and `hooks/status-icons.ts`, copied from cache-tax 2.5.1 by Karan Bansal (MIT, upstream commit e9446e0, the copy reviewed on 11/12/2026). Its licence is kept as `LICENSE-cache-tax` and credited in the README. Every change from upstream is marked "token-saver:" in the code:
  - A third display mode, `token-saver` (the default here), where token-saver's band draws the cache state and cache-tax draws no row of its own. `band` and `status` still work as upstream. On a surface with no band, the state still goes to the status entry.
  - `$.cacheTax.status()` also gives `contextTokens`, the size a cold send would rewrite.
  - Its hooks for the five events token-saver also hooks (session.start, prompt.submit, turn.step, turn.complete and the band) run token-saver's handler beneath their own, in place of `next`. Why: a mod may hook each such event once, and the checker follows `$` into another file only through a function declaration. So token-saver's five handlers are now top-level functions (`saverSessionStart` and the rest) that cache-tax.ts imports. Note: if the cache guard's part of one of these hooks fails, the engine skips the whole hook, token-saver's part included, for that event.
- New: a **Cache** line in the band. "cold · your next message rewrites up to 180k tokens." The word "cold" is bold blue (a new `cold` tone, the theme's `ide` colour, `COLD_COLOUR`), so it stands apart from amber, which keeps meaning a usage limit is getting close. It shows when the cache has gone cold at 50k tokens or more (the guard's own mark), while the new Cache watch switch is on. A running keepwarm always shows ("keepwarm on · 1h 20m left · pings cost tokens; /keepwarm off to stop"), switch or not, and in the red locked state too, because its pings cost tokens. A stopped keepwarm shows why. A warm cache shows nothing. The band's minute clock redraws it, so the cold line appears within a minute.
- Band: an opened chat shows usage at once. Why: usage figures come only with a reply in that session (the engine's `rateLimits` are "the rate-limit windows the last API response reported"), so an old chat showed no Week or 5-hour line until a message was sent. The limits are the account's, so each fresh reading is now stored (`pace-1`) and the next session to start shows the latest one until its own first reading replaces it; a window that has reset since counts as 0%, as before. Nothing is asked of Claude. New exported `storedPace`.
- Band: in an opened chat, the Context line uses the conversation size the cache guard read from the transcript until the first turn's end gives the context watch its own reading (same marks: 250k, or 150k ahead of pace).
- Band: the gear button sits centred beside every row shown (Week, 5-hour, Context, Cache), so the band is only as tall as its rows. Why: with no usage rows the button had a row of its own, leaving a blank strip above Context or Cache. With no row at all, the button alone shows, as before.
- Pane: the Cache clock placeholder ("Handled by cache-tax.") becomes a real switch, **Cache watch**, in "Watching usage". The pane now counts 8 switches.
- Manifest: cache-tax's options move here (Headless prompts, Auto keepwarm, Ping floor, and Display, now "Cache display" with `token-saver` first). **Auto keepwarm defaults to off here** (upstream: on), matching the setting used with cache-tax since 11/12/2026, so no settings change is needed.
- Types: cache-tax's `CacheTaxStatus` and `$.cacheTax` contract move into `types/index.d.ts`.
- Tests: a `cacheGuardEngine` helper answers what the guard asks of the engine (store, session id, version, model, clock, usage), used by the tests that run the shared hooks; the pane test expects 8 switches and the Cache watch; new checks for the Cache line (cold, warm, small, unknown, switch off), a running, budget-reached and stopped keepwarm, the line's place under Context, and one session start registering all four commands, the gear beside a lone Context line, stored readings (shape, shown when a chat opens, saved after a turn). 52 in all.
- The separate cache-tax mod should be turned off once this is installed: with both on, a cold send is asked about twice and the commands clash.

## 0.14.0 (14/12/2026)
The switchboard pane is refreshed, the Context line has one wording, the locked card is simpler, and two display glitches are fixed.
- Band: the Context line always reads "a good time to write a handover and start fresh." Why: one clear message; the 150k "next task unrelated?" wording was a second thing to read. The marks are unchanged (250k, or 150k when the week is ahead of pace).
- Band: the Context line is hidden in the red locked state. Why: no work can happen until the reset, so it is not relevant there.
- Band: the locked card's footer drops its "Week countdown" / "5-hour countdown" label, which repeated the title. The other window's figure stays, right-aligned. `Lock.barLabel` is removed.
- Fix: the countdown slot is 9 cells, up from 7 (METER_RESERVED 66 → 68). Why: "22h 47m" wrapped onto two rows in the desktop app, which draws text in a proportional semibold face, so 7 characters were wider than 7 cells. Figures and countdowns now use tabular (even-width) digits.
- Fix: a PC clock that is behind is detected (new `isClockBehind`): a reset further off than its window is long (a 5-hour reset 22h 47m away) cannot happen with a right clock. Cause, from the Windows System log (Kernel-General event 1): on 14/12/2026 at 5:51 pm Windows moved the clock forward about 18 hours, from 13/12/2026 11:54 pm; the clock had stood still while the PC was off. While the clock is behind, countdowns show a grey dash, "% of week gone" is left out, the Week is never called ahead of pace, the locked card shows the reset time instead of a countdown, and a "Clock" line says "PC clock is behind". Reset times come from Claude and are still shown.
- Pane: refreshed. A Usage section with meters coloured as the band's (red while locked) and a grey line under each (week gone, reset time and countdown); the switches in two groups, "Saving tokens" (with "7 of 7 switches on") and "Watching usage", each with its note under it in grey; savings as a table, This session beside All sessions, with a token total; Cache clock moves to the footnote. The pane's countdowns tick with the band's clock.
- New exported helpers for the pane: `paneUsage`, `savedCell`, `savingsTable`. `CONTEXT_ADVICE` holds the Context wording.
- Tests: expectations follow the new wording, the wider countdown and the locked card; new checks for the clock-behind detection, the pane's usage rows, the savings table and the pane's groups. 45 in all.

## 0.13.2 (13/12/2026)
- Band: the reset at the right end is now two fixed slots, the countdown right-aligned ("6d 22h", "3h 52m") and the clock time left-aligned ("Sun 8:00 pm", "Mon 1:00 am"), with the dot between them. Why: the hours, minutes, dots and weekdays did not line up from row to row, because each row's reset was right-aligned as one piece.
- Band: more space before the gear button (GEAR_GAP, 3 cells), beside the meter rows and the locked card.
- METER_RESERVED 61 → 66 for the wider reset slots and gap. Tests: the meter-width test follows (96 columns give about 30 cells). 41 in all.

## 0.13.1 (13/12/2026)
Reworked after seeing 0.13.0 in the app: it strayed too far from the chosen mock-ups, and the pace column took too much room. 0.13.0 was installed locally only, never pushed.
- Band: the meters stretch again, filling the room the other columns leave (no 32-cell cap now), as in mock-up B. Every meter row keeps the same columns, so the meters are the same length.
- Band: the pace words ("on pace", "slightly ahead", "ahead of pace") are gone; "50% of week gone" stays beside the figure. Ahead of pace still turns the Week bar and figure amber.
- Band: resets sit hard right as in mock-up B: a bold countdown and a grey clock time, "6d 23h · Sun 8:00 pm", without the words "resets in".
- Band: the Today row (daily budget) is removed, with its switch and stored figures. Why: "% of week gone" already does that job.
- Band: the locked state follows mock-up C: a red rounded border; "Weekly limit reached" in red with "Back at 8:00 pm · 4h 10m to go" under it; a large countdown on the right (large on desktop; the terminal has one text size); a full-width red bar; and a grey footer, "Week countdown" on the left and the other window ("5-hour window 19% · resets in 20m") on the right. No padlock: the band has no icons, and symbol characters drew at the wrong width in 0.9.0.
- METER_RESERVED 87 → 61; it now only sets the meter's minimum fill (one cell's worth), not its width.
- Tests: expectations follow the new columns and locked card; the daily budget tests are removed. 41 in all.

## 0.13.0 (13/12/2026)
The band gets aligned columns, a locked state, a live countdown and a daily budget. Chosen from mock-ups on 13/12/2026 (a mix of B "column grid" and C "locked state").
- Band: meter rows are now columns: label, meter, figure, a fixed-width pace column ("50% of week gone · on pace"), then the reset. Why: the two "resets in" notes did not line up. The dots between figure, pace and reset are gone; the columns separate them.
- Band: each reset shows the clock time too: "resets in 4h 10m · 8:00 pm", with the weekday when it is not today ("Sun 8:00 pm"). Local time.
- Band: ahead of pace, the whole Week bar and its figure turn amber, not only the part past an even pace. "ahead of pace" stays amber. Why: a clearer early warning before the limit.
- Band: locked state. When the week or the 5-hour window reaches 100%, the rows give way to one red block: "Weekly limit reached" (or "5-hour limit reached") · "back at 8:00 pm", a red bar showing how far through the window it is, the countdown, and the other window's figures in grey. The week wins when both are locked. Claude's own "Weekly limit reached" banner stays: mods cannot hide it (it is not one of the parts the mod API exposes).
- Band: live countdown. A local timer redraws the band each time the countdown's minute changes, then every second in the last minute. It reads only the stored reading and the PC's clock: no request to Claude and no usage. A window whose reset time has passed reads 0% until the next reading.
- Band: new Today row under Week, "Today 14% · 8% left" (amber, "2% over", once spent). Today's budget is what was left of the week at local midnight, shared by hours between today and the rest of the week, so short days (the evening the week starts, the last day before the reset) get a short share and an unused day raises every later day's share. It is fixed for the day. Start-of-day figures are kept in the mod's store (day-1, last-week-1), shared by all sessions. Use on another device overnight only shows after your next message here, so it counts against today.
- Switchboard: new "Daily budget" switch (on by default; needs the usage pacer).
- METER_RESERVED 76 → 87 for the pace column and clock time. On narrow windows the meter reaches its 12-cell minimum sooner.
- Tests: band expectations follow the columns; new checks for clock times, the countdown, the tick timing, the locked state (functions and the drawn band), the daily budget (including a skipped Monday) and the Today row. 43 in all.

## 0.12.0 (13/12/2026)
- Band: the Week line ends with "resets in 3d 12h", like the 5-hour line. Why: the two rows now match, and when the week resets matters more than how much of it has gone.
- Band: any use above 0% fills at least one cell of the meter (meterShares takes a minimum share). 0% still draws empty. Why: at 1% the fill was almost invisible.
- METER_RESERVED 57 → 76, to make room for the reset time. On narrow windows the meter reaches its 12-cell minimum sooner.
- Tests: Week line expectations include the reset time; new checks for the minimum fill; the meter-width test follows the new reservation (96 columns now give a 20-cell meter).

## 0.11.2 (13/12/2026)
- Band: the Week and 5-hour figures drop the word "used" (the bar already says it). Why: redundant.
- Band: each figure sits in a fixed four-character slot, right-aligned, so "1%", "98%" and "100%" line up on their % signs and the grey details after them start in the same column. Why: rows with different digit counts were misaligned.
- The meter gets the five characters "used" took (METER_RESERVED 62 → 57). The alert text and paceLine still say "used", because they are read on their own without a bar.
- Tests: three band expectations updated to the new wording, and the meter-width test follows the new reservation (77 columns now give a 20-cell meter).

## 0.11.1 (12/12/2026)
Prepared for sharing on GitHub (mossypng/token-saver). No change to how the mod works.
- plugin.json: author is now the GitHub name, the description no longer names a person, and the licence is MIT. Why: the repository is public.
- A test's file path no longer holds a Windows user name, and a changelog entry no longer names another project.
- New: README.md (what each saver does, how to install), LICENSE (MIT), and `.claude-plugin/marketplace.json`, so the mod installs with one line from GitHub.
- The module's header comment no longer names an old version (0.7.0).

## 0.11.0 (12/12/2026)
- Band: the Week and 5-hour lines show at all times once there is a usage reading, not only when the week is ahead of pace or the 5-hour window is nearly spent. Colouring and pacing rules are unchanged: on pace, everything is grey. Why: to see usage at a glance without waiting for a warning. The pacer switch still turns them off.
- Band: the gear button is centred vertically beside the Week and 5-hour lines, instead of sitting on the Week line. It is still a normal-sized button: the band refuses buttons that hold a box (the engine's rule), so it cannot be stretched to the height of both lines. Context still runs full width underneath, and the gear still gets its own row above Context when Context is the only line.
- Tests: "on pace" tests now expect the Week line, in grey, with the gear. 36 in all.

## 0.10.0 (12/12/2026)
A gear button (⚙) on the band opens the switchboard pane, and the pane now holds everything /savings showed.
- Band: a gear button at the right end of the first meter row (Week, or 5-hour). Why: typing /switchboard each time was annoying. An icon rather than the words "Token Saver", so it is small and square.
- Band: the button never shares the Context line. When Context is the only warning, the button sits on a slim row of its own above it. Why: the Context line runs the full width and would wrap with a button beside it.
- Band: always shown now. With no warnings it is one slim row holding only the button, so the pane is always one click away.
- Pane: adds the "All sessions" totals and the note that figures are estimates, so it shows everything /savings printed.
- /savings now opens the pane instead of printing text in the chat. /switchboard still works.
- Pane: if saved totals cannot be read, it still draws, with the totals shown as nothing saved yet.
- Tests: two new band tests check the button: alone with no warnings, and on its own row above a lone Context line. 36 in all.

## 0.9.2 (12/12/2026)
- Band: the `·` separators are always grey. Before, a separator took the colour of the text after it, so the one before "ahead of pace" was yellow. Why: yellow should land on the words that need attention, nothing else.

## 0.9.1 (12/12/2026)
Fixes the band, which 0.9.0 broke in the desktop app.
- Why it broke: 0.9.0 built its meters from text characters (`█`, `░`, `│`). The desktop app's font draws those wider than the layout allowed, so meters wrapped onto a second line, the `░` track drew as a coloured speckle, and the fill was bright white.
- Meters are now bars of Boxes (solid shapes), as the mod docs advise for usage against a limit. They draw at the same width on every surface and cannot wrap. Each is a half-height bar: a dark graphite track (`#3A3D42`, its end is 100%) holding a grey fill (`#9AA0A6`, current use). The style was chosen from three previews (A theme colours, B graphite, C graphite half-height): C.
- The pace line is removed: "ahead of pace" already says it, and the line looked odd. On the Week meter, use past an even pace is still yellow while the week is ahead of pace. The 5-hour meter turns yellow only from 75%.
- Context has its own full-width line under the meters, with shorter wording so it fits on one line: "next task unrelated? /clear or start fresh; otherwise write a handover first."
- A little space between rows; the meter is 12 to 32 cells wide (was 40 at most).
- Tests: the meter tests are rewritten for the bar's shares; the band tests are updated. 34 in all.

## 0.9.0 (12/12/2026)
The band's meters now show three things at a glance: maximum, current use and an even pace.
- Maximum: the meter is always drawn full length as a faint track (`░`), and its end is 100%. The dots are gone. Why: the empty space used to look like gaps, so the pace line read as the end of the meter.
- Current use: a solid fill (`█`), brighter than the track.
- Even pace: a thin bright line (`│`) where use would be if spread evenly over the window. It sits between cells, so it no longer takes a cell's place. The 5-hour meter has one too.
- On the Week meter, use past the pace line turns yellow when the week is ahead of pace, so the yellow length shows how far ahead you are. The 5-hour meter still turns yellow only from 75%: being ahead of a 5-hour pace isn't a warning by itself.
- The meter uses the band's spare width: from 12 cells up to 40, depending on how wide the band is.
- Tests: the meter tests are rewritten for the track, fill and pace line, and a new test covers the width. 34 in all.

## 0.8.1 (12/12/2026)
- Band: each meter now sits in a fixed-width column, so the percentages line up however full the meter is. The Context row keeps the same empty column, so its token count lines up too. Why: the desktop app's font draws a full cell wider than a dot, so a fuller meter pushed its number further right.

## 0.8.0 (12/12/2026)
A clearer band above the prompt. Same rules for when it shows; only its look changes. It is still drawn by the app alone: no AI calls, nothing added to Claude's context.
- New layout: one row per item (Week, 5-hour, Context). Each row has a dim label, a 12-cell meter, the number in bold, and then grey details. Before, it was two long wrapped sentences, all in yellow.
- The Week meter marks an even pace with `│`. If the bar runs past it, you're using the week faster than time is passing.
- Warning yellow goes only on what needs attention: "ahead of pace", an over-pace meter, a 5-hour window at 75% or more, and the context size. Everything else stays neutral ("one colour, one meaning"; label, value, grey details).
- Shorter wording: "80% of week gone" instead of "80% through"; context advice cut to one short line.
- The switchboard pane and `/savings` keep their existing text.
- Tests: band tests updated for the new rows; 2 new (the meter, and where yellow is used). 0.7.0 is backed up to ~/.claude/mod-backups/token-saver-0.7.0.

## 0.7.0 (12/12/2026)
Three additions aimed at running out of usage less often, without changing how Claude works on code. Each was checked against Claude Code's mod API and the official docs first. All three use no AI calls and add no text to Claude's context.
- New: usage pacer (switch "Usage pacer", on by default). Reads the 5-hour and weekly usage windows Claude Code already reports after each reply, and when a window moves between replies (the engine pushes these; nothing is polled). The switchboard and `/savings` show a line such as "Week 62% used, 45% through (ahead of pace) · 5-hour 30% used, resets in 2h 10m". A warning shows above the prompt only when the week is 5 or more points ahead of the clock, or the 5-hour window passes 75%. Why: you could only see the drain once you ran out.
- New: Bash output tidier (switch "Bash output tidier", on by default). Before command output reaches Claude, it removes terminal colour codes, keeps only the last redraw of a progress bar, drops "npm notice" lines, and folds 4 or more identical lines in a row into one line plus a count. Every other line, errors and failing tests included, passes through word for word; nothing is cut by length. It acts only when it saves 200 characters or more. Why: build, install and test output often carries this noise, and the docs recommend pre-processing output with hooks. The docs' own example (keep the last 100 lines) was rejected because it can hide the real error.
- Context watch: when the week is ahead of pace, the warning comes at 150k tokens instead of 250k, and suggests /clear or a fresh session if the next task is unrelated, or a handover first if not. On pace, nothing changes.
- `/savings` counts the Bash tidier's savings, estimated at 4 characters a token.
- Tests: 7 new (pacer readings and wording, quiet on pace, the early mark, the band with both lines, tidy rules, the Bash hook end to end). 31 in all, all passing.

## 0.6.0 (12/12/2026)
Changes from an independent security review of 0.5.0. That review found nothing malicious and no data sent anywhere but Anthropic; these changes make the input router safer and cheaper.
- Input router: connector results are condensed only from read-only tools. A tool's own name has to start with a read word (get, read, list, search, query, find, fetch, download, describe, view, lookup). Why: the notes tell Claude to "make the same call again" for the full result, and for a tool that changes things (such as a Salesforce update or a Google Docs edit) that would have repeated the change.
- Input router: results about money or exact figures are never condensed, even from read-only tools (names with account, balance, position, portfolio, order, trade, price, payment, invoice, transaction, value, soql, spreadsheet or ledger). Why: a summary could drop or blur a number.
- Input router: `.md`, `.markdown` and `.txt` files are never condensed. Why: they are usually read to be edited (CLAUDE.md, CHANGELOG.md), and condensing them forced a second, full read, so they cost more tokens, not fewer.
- Input router: the threshold rises from 8,000 to 30,000 characters (about 7,500 tokens). Why: below that, the notes saved only about 1,000 tokens each, not worth Haiku's call and the delay on every read.
- Half-size screenshots: zooms are no longer halved; only plain screenshots are. Why: a zoom is taken to read fine detail, and halving it defeated its purpose.
- Tests: new tests for the read-only and exact-figures rules, a tool that changes things, the new threshold, and zooms. Existing tests updated to match.

## 0.5.0 (11/12/2026)
- New: context watch (switch "Context watch", on by default). After each reply in the main conversation it reads the conversation's size from Claude Code's own status-line figures; once that passes 250,000 tokens, a warning line shows above the prompt: "Context is …k tokens: a good time to write a handover and start a fresh session."
- Costs nothing: it uses only the plain size reading, which Claude Code documents as free (no AI model call, no token-count request). Two tests check that no model call is made.
- It only warns. Writing the handover is left to the project setup kit's `handover` entry in `project-log/`, and starting a fresh session is your call.
- Replaces the planned Handoff mod, which would have duplicated the kit's handover.

## 0.4.0 (11/12/2026)
- New: input router (switch "Input router", on by default). When Claude reads a document, log or data file, or a connector (Google Drive, Docs and so on) returns text, over about 2,000 tokens (8,000 characters), Haiku condenses it into notes: a short summary, exact quotes of the parts that bear on your latest message, and a one-line list of what else is in it. Claude gets the notes instead of the whole text.
- Every set of notes starts with a header saying it is condensed, how big the original was, and how to get the exact text.
- Safety nets:
  - Edit guard: an Edit or Write to a file Claude has seen only as notes is refused until Claude reads its exact text (a Read with a line range, or the same Read again).
  - Escape hatch: a Read with a line range always returns exact text; a repeated connector call with identical arguments returns the full result.
  - Never condensed: source code and config files (.ts, .py, .json, .yaml and so on), images, PDFs, notebooks, results with images, the desktop app's own tools, the browser, and screen control.
  - If Haiku fails or its notes wouldn't be shorter, the full text goes through unchanged.
- `/savings` counts tokens kept out of the conversation, estimated at 4 characters a token. Haiku's own cost is not subtracted (it reads the full text, at Haiku's much lower price).

## 0.3.0 (11/12/2026)
- New: effort optimiser (switch "Effort optimiser", on by default). At the start of each reply in the main conversation, plain rules (no AI call) read your message:
  - a short, plain factual question ending in "?" (what/which/is/can/how many...) → low effort;
  - a thank-you → low effort;
  - a short "explain/describe/what is" request → medium effort;
  - anything else is left alone: carry-on replies ("yes, build it", "re-test", "ok"), any work or deep-thinking word (build, fix, change, review, recommend, why, install, deploy, security...), slash commands, messages with attachments, and anything over 300 characters or 3 lines.
- Only ever lowers effort, never raises it, and only for the main conversation (helpers keep their own). The status line shows "Effort low for this reply (a simple question)" while it applies.
- `/savings` counts replies run at lower effort, by level. It counts replies rather than tokens, because the thinking that was skipped can't be measured.

## 0.2.1 (11/12/2026)
- Fix: the subagent selector read words inside file names and web addresses as part of the task. In the first live test, "CHANGELOG.md" matched the "change" rule, so a read-only helper went to Sonnet instead of Haiku. Paths and addresses are now ignored, and "change" only matches the word itself (change, changes, changed, changing).
- The live test did confirm the selector works: the helper reported running as claude-sonnet-5-5 rather than Opus.

## 0.2.0 (11/12/2026)
- New: subagent model selector (switch "Subagent model selector", on by default). When Claude starts a helper agent without naming a model, plain word rules (no AI call) pick one:
  - risky or deep-thinking work (security, deploy, delete, payments, design, planning, debugging, reviews, and very long briefs) stays on the session's own model;
  - simple reading, fetching, searching or summarising with no changes goes to Haiku;
  - everything else goes to Sonnet.
- Safety limits: never moves a helper to a stronger model than the session's own; never touches a helper whose model Claude chose, forks, teammates or the Plan agent; never sets Sonnet on agent types that may already run on a cheaper model (Explore, web-fetch, claude-code-guide, statusline-setup).
- `/savings` shows how many helpers were moved and to which model. It counts helpers rather than tokens, because the tokens are still used, just at a lower price.
- Fix: a switch that was never pressed showed "Off" in the pane even when its default was on.

## 0.1.1 (11/12/2026)
- Fix: in a batch of browser steps, a screenshot taken deliberately at full size was also counted as a saving. Found in the first live test (3 counted instead of 2; ~1,853 tokens instead of ~960). Now only screenshots this mod halved are counted.
- Savings totals restart from zero (new storage key `totals-2`), dropping the miscounted test figures.

## 0.1.0 (11/12/2026)
- First version.
- Switchboard pane (`/switchboard`): switch each saver on or off; choices are kept across sessions.
- `/savings`: tokens saved this session and across all sessions, by saver.
- Half-size browser screenshots: screenshots and zooms in the built-in browser that don't set their own size are taken at 50%, cutting image tokens by about three quarters. No AI model is used. Clicks still use full-size coordinates, so navigation is unaffected.
- Savings are estimates: worked out from each screenshot's real size where it can be read, otherwise ~900 tokens per screenshot.
- Placeholders for the planned savers (subagent selector, effort optimiser, input router, handoff). Cache clock is covered by cache-tax.
