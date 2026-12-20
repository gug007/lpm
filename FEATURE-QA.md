# Feature QA: Prompt composer (area `composer`)

All 16 features tested (3 highlights, 13 features). 9 issues found, 9 fixed here, uncommitted. None left open. 7 videos.

## Setup

- Test instance A ("FQ Composer A", own data folder and sandboxed home, Vite on 9603) with sample projects only, daily ping and crash reports off. Instance B, paired with A over loopback, for the connected-computer checks.
- A stub `claude`/`codex` logs every byte the composer sends, reports Running/Done/Waiting/Error over the instance's socket, writes a Claude-style transcript, and handles `/model`, `/effort` and ⇧⇥. A stub VoiceToText server stands in for the speech app.
- Real Claude Code (Haiku, via `~/.lpm-qa/hc/run.sh`) was used only for what a stub can't settle: how it reads `@` paths, what it calls commands in folders, and what it prints when signed out. Real Codex was opened with a dummy key in the sandbox, with no model calls.
- "Before" is the original commit's binary and page code, run on the same sandbox with the same steps.

## Features

| # | Feature | What was tested | Result |
|---|---|---|---|
| 1 | A composer under every terminal | Enter sends, ⇧Enter adds a line, multi-line goes as one paste, `"`, `$HOME` and backticks arrive unchanged, undo and redo, ⌘I hides it and the button brings back the draft and focus | Pass |
| 2 | @ mentions | Files, folders, changed files, branches, projects, copies, memory sessions, terminals, service logs, commits, agents; names with spaces, quotes, `$`, `;`, `(`, `-`, brackets, unicode, emoji; a project on a paired computer | Issues 1 and 7, fixed |
| 3 | Slash commands with hints | Claude's and Codex's lists against the real CLIs, project commands, skills, folders, odd headers, hints after a pick, a command added mid-session, paired computer | Issues 2 and 3, fixed |
| 4 | Images and files | Paste, drop, preview, send; odd names, a 28 MB image, a broken image, a folder, unsupported files; image drafts over a tab switch and a relaunch | Pass |
| 5 | Switch model and effort | Claude: model, levels, Auto, Ultracode, keyboard, mid-turn. Real Codex: model and level, and a clear message when its picker lacks a model | Pass |
| 6 | Switch the agent's mode | ⇧⇥ for Claude (stub) and for real Codex | Pass |
| 7 | Refine with AI | Ready-made rewrites, your own rewrite, stop, failure, no agent installed, images kept through a rewrite | Issue 4, fixed |
| 8 | Copy the last answer | The button, the list of the 20 newest answers, exact markdown | Pass |
| 9 | Prompt tabs and drafts | ⌘⇧T, ⌘⇧W, switching tabs and projects, drafts in two prompt tabs over quit and relaunch, Save as draft with Undo | Pass |
| 10 | History and favorites | ↑/↓, this project and all projects, favorites, folders with odd names, search | Pass |
| 11 | Send later | Near times, under 5 minutes refused with a reason, with an image over a relaunch, tomorrow, hourly repeat, edit to a new time, cancel with Undo; closing the tab (Undo keeps the schedule, otherwise it's kept as a draft and lpm says so); Mac asleep at the due time, due while lpm was closed, 2 minutes late (sent), the missed card | Issues 5 and 9, fixed |
| 12 | Send when done | Queue behind a turn, an error and a question; "Close when done" with a prompt queued (it runs first, then the tab closes); relaunch while queued (shown as missed); two captured Claude Code hook streams replayed (`cc-race`, `cc-bgagent-blur`): sent 2 to 3 s after the real end of the turn, not in the split-second Done in between | Issue 6, fixed |
| 13 | Send to another tab | Send and move to input; same project, other project, busy agent, a new tab in a project that isn't open, an existing draft kept, an image with its chip; paired computer; an image to another computer refused with a reason | Pass |
| 14 | Voice dictation | Live words, insert mid-sentence, cancel, Escape, refused microphone, VoiceToText quitting mid-take, leaving the tab or the project while recording | Issue 8, fixed. Real speech: see "Not tested" |
| 15 | Video answers | Setup list and its states, the switch, off again after one send, the request sent to Claude and Codex, a queued video prompt, an MP4 with spaces in its name played in the chat, voice preview, a failure with its reason | Pass, without recording a video |
| 16 | Toolbar customization | Move to More, pin back, every tool from More, reset, kept over a relaunch | Pass |

## Issues

Each was reproduced at least twice on the original build and checked in the relaunched fixed build.

### 1. A mentioned file or folder with a space in its name never reaches Claude Code (fixed)
- Symptom: picking `my file.txt` from the @ list sends `@my file.txt`. Claude Code looks for a file named `my` and attaches nothing.
- Repro: put a secret word in `my file.txt`, mention it and ask for the word. Real Claude Code answers `NONE` to `@my file.txt` (twice) and `PELICAN` to `@"my file.txt"`.
- Cause: the composer, the chips and the Files tab wrote the path raw. Claude Code needs quotes around a path with a space; Gemini CLI needs backslashes.
- Fix: new `src/mentionPath.ts`, used by `components/TerminalComposer.tsx`, `composerChipCapture.ts`, `composerMentionChips.ts` and `files/mentionInAgent.ts`. Paths without spaces are unchanged.
- Checks: `mentionPath.test.ts`, `mentionInAgent.test.ts` and the chip tests.
- Video: `~/Movies/explaincast/fq-composer-01-mention-spaces/fq-composer-01-mention-spaces.mp4`

### 2. Slash commands in a folder are offered under the wrong name (fixed)
- Symptom: `.claude/commands/ops/restart.md` is offered as `/restart`. Claude Code calls it `/ops:restart`.
- Cause: `aigen.rs` used only the file's name, here and in the script for remote projects.
- Fix: new `src-tauri/src/agent_command_files.rs`; `aigen.rs`, `lib.rs`. Your own commands are now also found when `CLAUDE_CONFIG_DIR` is set (one shared `claude_dir()` in `agentdirs.rs`, also used by `lpm_commands.rs` and `lpm_commands_import.rs`).
- Checks: Rust tests, one of them running the remote script.
- Video (shared with 3): `~/Movies/explaincast/fq-composer-02-slash-commands/fq-composer-02-slash-commands.mp4`

### 3. Slash command hints and descriptions go missing, and new commands don't show (fixed)
- Symptom: a command with `argument-hint: [issue-number]`, or a description with a colon in it, loses its hint and shows the first line of its text instead. A command added while a tab is open isn't offered there.
- Cause: the hint was read as a list and dropped, and one header line that isn't strict YAML threw out the whole header. The list was read once per terminal.
- Fix: `agent_command_files.rs` reads each field on its own; `hooks/useSlashCommands.ts` and `TerminalComposer.tsx` read the list again when you type `/`.
- Checks: Rust tests, `useSlashCommands.test.tsx`.
- Video: shared with 2.

### 4. Refine with AI hides why it failed (fixed)
- Symptom: with Claude Code signed out, the message says only "claude failed".
- Cause: Claude Code prints its reason ("Not logged in · Please run /login") as its answer; `aigen.rs` looked only at the error stream, which is empty.
- Fix: `failed()` in `aigen.rs`. Commit messages and the other AI actions that run Claude Code use the same code.
- Checks: Rust tests; in the app, with a captured signed-out answer.
- Video: `~/Movies/explaincast/fq-composer-03-refine-error/fq-composer-03-refine-error.mp4`

### 5. "5m" in Send later can't be scheduled (fixed)
- Symptom: typing `5m` sets five minutes ahead, then within half a minute the button turns into "Pick a time at least 5 min ahead" and goes dead. Pressing it sooner can do nothing at all.
- Cause: the picked time was compared with the moving clock, so it was soon less than five minutes away.
- Fix: `SendLaterPopover.tsx` keeps the limit from the moment the time was picked.
- Checks: `SendLaterPopover.test.tsx`; in the app it still schedules 45 s later.
- Video (shared with 9): `~/Movies/explaincast/fq-composer-04-send-later/fq-composer-04-send-later.mp4`

### 6. A paused queue says it is still waiting (fixed)
- Symptom: after the agent stops on an error, the queued prompt is rightly held back, but the box still says "1 queued for when Claude 6 is done", so nothing seems to happen.
- Cause: the tray never showed the reason lpm already had.
- Fix: `sendLater/status.ts` (`queueHeading`) and `ComposerQueue.tsx`: "1 queued · Paused · Claude 6 hit a problem · Send now sends it anyway", and the same for a question waiting for your answer. lpm Link says it too: `QueuedPromptsView.swift`, `TerminalComposer.swift`, `ComposerQueue.kt`, `QueuedPrompts.kt`, `TerminalComposer.kt`, `strings.xml`, `PROTOCOL.md`.
- Checks: `status.test.ts`; Android `QueuedPromptsTest`; iOS, see Checks.
- Video: `~/Movies/explaincast/fq-composer-05-paused-queue/fq-composer-05-paused-queue.mp4`

### 7. The @ list misses files and memory sessions made while you stay in the box (fixed)
- Symptom: a file your agent has just saved, or a memory session it has just written, isn't offered until you leave the prompt box and come back.
- Cause: both lists were read only when the box got focus.
- Fix: files and changed files are read again when you type `@` (`hooks/useMentions.ts`, `TerminalComposer.tsx`); memory sessions are read again when lpm announces that one was saved (`hooks/useMemorySessions.ts`). An open list is updated in place (`mentions.ts`).
- Checks: `mentions.test.ts`, `useMemorySessions.test.tsx`; an open list left alone makes no page changes.
- Video: `~/Movies/explaincast/fq-composer-06-fresh-mentions/fq-composer-06-fresh-mentions.mp4`

### 8. Dictation stopped from another tab is lost to the clipboard (fixed)
- Symptom: start dictating in one tab, switch tab or project, press Stop and insert. The words never reach the prompt, and the transcript replaces what was on your clipboard.
- Cause: a tab you leave takes its prompt box off the page, and a hidden project's box refuses inserted text.
- Fix: `dictation/insert.ts` writes into a hidden box directly; new `dictation/composerTab.ts` adds the words to the draft of the tab you started in and says "Added to Claude 3"; `store/dictation.ts`, `useDictatedDrafts.ts`, `TerminalComposer.tsx`. The clipboard is used only when that tab is closed.
- Checks: `insert.test.ts`, `store/dictation.test.ts`; in the app: tab switch, project switch, and coming back before stopping.
- Video: `~/Movies/explaincast/fq-composer-07-dictation-tab/fq-composer-07-dictation-tab.mp4`

### 9. A prompt set for tomorrow has its time cut off (fixed)
- Symptom: the strip in the prompt box shows "Tomorro" or "Tomorrow 9:00 · in 13h 5", cut off at the edge.
- Cause: labels always opened to the right of their dot, even with no room there.
- Fix: `sendLater/stripLayout.ts` and `SendLaterStrip.tsx` open a label to the left when there is no room ahead, and one that still can't fit ends in "…".
- Checks: 3 new tests in `stripLayout.test.ts`; one and two prompts in the app.
- Video: shared with 5.

## Checks

- Frontend: full vitest run, 8,800 passed, 2 skipped. `monacoRuby.test.ts` (not touched) timed out while loading in the full run and passes alone. `tsc --noEmit` clean.
- Rust: `cargo test --lib -- aigen agent_command_files lpm_commands agentdirs`: 276 passed. `cargo check` passes for Windows (`x86_64-pc-windows-gnu`). It also passed for the headless build on Linux (`--all-targets --no-default-features --features headless`, in `lpm-linux`), before the cleanup below; the warnings are in files not touched here. `rustfmt --check` clean on the new file.
- Android: the queue tests in `:feature:terminal:testDebugUnitTest` and `spotlessCheck` pass.
- iOS: the app and its tests compile for the simulator with no warnings in the changed files (after regenerating the ignored, outdated Xcode project with `xcodegen`). The test suite was not run: another session held the simulator the whole time. The new function's four checks pass when run on the Mac by themselves.
- Videos: all 7 recorded with the cloud voice, 46 to 53 s each, 0 failures and 0 warnings in their reports; every scene looked at.

## Cleanup of the fixes

After the app checks and the videos, the fixes were simplified with the same behaviour: shared helpers instead of copies, and fewer reads (typing `@` now makes 2 reads instead of 7). This was checked with the tests above and in the browser build of the same UI (new file and new command offered, a spaced file sent in quotes, a mention from the Files tab), not in a rebuilt desktop app.

## Same problems elsewhere, not changed

- lpm Link still sends a mentioned path with a space without quotes (issue 1), on iPhone and Android, from the composer and from the file preview.
- lpm Link reads its @ and slash lists only when the composer appears (issues 3 and 7).
- The Mute dialog has the same moving five-minute limit as Send later had (issue 5): `MuteProjectDialog.tsx`.
- The Toolkit still names a command in a folder by its file name only (issue 2): `agent_caps/scan.rs`.
- lpm Link works out why a queue is paused from the agent's state. The desktop app could send the reason instead, so the two can't disagree (issue 6).
- On the desktop, a new slash command appears in an open list only after the next key.

## Suggestions, not changed

- Closing a prompt tab that has text throws the text away with no undo.
- An edited queued prompt goes to the end of the queue.
- Commands and skills that come from Claude Code plugins aren't in the slash list.
- After an agent has quit, the queue still says "for when Claude is done".
- The search in "Send to another tab" doesn't match a paired computer's name.

## Not tested, and why

- Real speech: one short take through the real VoiceToText app connected and recorded, but heard nothing ("No speech detected"). The microphone in use couldn't pick up the test speech from the speakers, and I didn't change the sound settings. Everything after the speech app was tested with the stub.
- "Install all" in the video setup: it installs about 1 GB into the real global npm folder. The list and each part's state were tested with stand-ins.
- Gemini CLI: the way it wants spaces written comes from its source, not from a run.

## Cleanup

Test apps quit, dev server and stubs stopped, sandbox folders, build output (Rust, Android, iOS) and test web data deleted, the `lpm-linux` copies removed and the VM stopped. No locks held. The videos and this report stay.

## Incidents

- Early in the run, one test dictation wrote "add a retry to the payment call" to the real clipboard and replaced what was there, because a page reload had dropped my clipboard guard. The old content can't be restored. The guard now goes back on before every step, and it caught every later write.
- A short test tone may have been audible for a fraction of a second.
