# Feature QA — Terminals & AI agents (`agents`)

Duplicate: `/Users/gug007/Projects/lpm-uLqhQ4` (sidebar label lpm-qa-agents). Date: 2026-12-20.
Feature list: `AGENTS_AREA` in `website/app/features/_components/data-agents.ts`: 3 highlights + 19 features = 22.

## Setup

- Test instance **a**: a debug build of this duplicate (`TAURI_CONFIG` devUrl → Vite on :9602) in lesson mode, with its own data dir
  (`~/.lpm-qa/fq/agents/a`), sandboxed HOME / `CLAUDE_CONFIG_DIR` / `CODEX_HOME` (`~/.lpm-qa/fq/agents/home`), and projects under
  `/Users/Shared/lpm-qa/fq-agents/a` (seeded sample: storefront, payments-api, docs-site, marketing-website-…). Ports: remote 30200,
  peer 32200, services 20200. Lesson mode installs no hooks into the real `~/.claude`, runs no skill refresh, sends no daily ping and
  runs no update check. Secrets go to a file store under the instance dir, never the Keychain.
- "Before" build for comparisons: the unmodified checkout's binary and CLI in `~/.lpm-qa/fq/agents/before`.
- Agents: no real agent CLIs were run. A scripted fake `claude`/`codex` (`fakeagent.py` on the instance's PATH) writes real-format
  transcripts and replays the hook payloads captured in `~/.lpm-qa/hc`. Codex/OpenCode session stores were seeded with sample rows.
- CLI against the instance: this duplicate's `lpm` with every `LPM_*` var stripped, `LPM_DIR`/`LPM_SOCKET_PATH` set to instance a.
  Checked `lpm list` showed only sample projects before any state-changing command.
- Instance b, the share relay and computer use were not needed and not started. No locks were taken (the `lima` lock was held by
  another agent the whole time).

## Features

| # | Feature | What I tested | Result |
|---|---|---|---|
| H1 | One-click agent launchers | Claude and Codex header buttons start their CLI in a new tab in the project folder. **+ Action → Suggested** lists Claude Code, Codex, Gemini CLI and OpenCode (all on PATH) plus the project's own commands. | PASS |
| H2 | Live agent status | Replayed hooks and the fake agent: Working → Needs you → Done, Problem; tab dot and sidebar rows with a running timer; clicking a sidebar row opens its tab; `lpm status` shows the same. | PASS, except **issue #3** (fixed) |
| H3 | Alerts when an agent needs you | A sound plays (counted `afplay` children) for Done, Needs you and Problem; sound settings save for a system sound, your own file and None (None silences it); the chosen system sound plays. | PASS (sounds). System banners not testable on an unbundled debug binary |
| 1 | Terminal tabs per project | ⌘T opens a tab in the project folder with the login shell; ⌘W closes it; undo close brings it back (same shell process). | PASS |
| 2 | Split panes | ⌘D / ⌘⇧D, the toolbar split buttons, stepping between panes from the keyboard, fullscreen and exit (button and Esc), layout kept per project across switches and relaunches. | PASS, except **issue #1** (fixed). Dragging a tab into a pane or onto an edge: covered by `paneMoves.test.ts` only, not done live (dnd-kit needs real pointer drags) |
| 3 | Resume past sessions | Claude and Codex sessions listed, including ones started outside lpm; search; reopen in a new tab; hide. | PASS, except **issue #2** (fixed) |
| 4 | Session restore | Quit and relaunch: tabs, splits, labels and pins come back; Claude tabs resume their conversation; plain shells start fresh. | PASS for agents and shells. **Open:** button tabs don't re-run (see Open issues) |
| 5 | Fork a conversation | Composer toolbar Fork (whole conversation into a new tab); chat view "Fork session" on a message (cut at that turn, transcript written 0600); **Fork into copy** → dialog → new duplicate with the full transcript and a new session id. Original left unchanged. | PASS |
| 6 | Tabs that keep up | Claude tab takes the conversation title; rename; emoji; pin (close refused); undo close within a few seconds. | PASS |
| 7 | Find and filter output | ⌘F on a terminal and on a service log: match count, 1000+ cap, Unicode, regex, "Invalid pattern", match case; Filter mode keeps only the matching lines (substring by design, so the regex/case toggles hide). | PASS |
| 8 | Smart copy, clickable paths | `src/cart.js:1:14` in agent output opens the file viewer at line 1, col 14; README.md link opens the viewer. Smart copy (rejoin wrapped lines, strip margins): `copySelection` unit tests pass. | PASS for paths. Smart copy and URL-opens-browser not done live: they would overwrite the user's real clipboard / open their real browser |
| 9 | Clipboard from terminal apps | OSC 52 handling read in `InteractivePane.tsx` (gated, writes through the clipboard API). | Not testable live: it writes the user's real system clipboard |
| 10 | Paste screenshots for agents | Dropped files (synthetic `tauri://drag-drop`) onto a terminal: shell-quoted paths typed into the pane under the pointer; one image path is double-quoted for agents by design; drop on the composer attaches the image. | PASS for drop. Clipboard paste not done (real clipboard). SSH/paired-computer upload not tested (no second computer) |
| 11 | Images and speech from agents | No key saved: `lpm generate image` shows the key prompt naming the provider; Cancel → "lpm: no Google Gemini key was added in lpm, so nothing was made", exit 1, no file. `lpm generate models` lists the missing keys. | PASS for the key-absent path. Real generation and phone approval not run: needs the user's API keys |
| 12 | Talk: one sentence to an agent | Typed path ("Type instead"): plan card (Duplicate · storefront, name, Claude Code, task) → Approve creates the duplicate and starts Claude with the task while I stay in storefront. The planner call was answered by the fake `claude -p`. | PASS (typed). Voice not tested: the VoiceToText app running is the user's own |
| 13 | To-dos for later | Send menu → Save as to-do → toast "Saved to storefront's to-dos"; To-dos page with `@` project picker; Run with Claude opens a tab named after the to-do and sends it; after the turn: "Needs your review · Claude finished". | PASS |
| 14 | Chat view for agent tabs | ⌘⇧Y and the Chat button: transcript renders, live Working → answer mid-turn, clickable paths, Undo this turn, fork marks. App idle CPU stayed under 1% with the chat view open. | PASS |
| 15 | Standalone terminals | Terminals page: tabs, splits, composer; cwd is the sandbox root; `LPM_PROJECT_NAME=__global__`. | PASS |
| 16 | Detached windows | Detach a project: it opens in its own window and the sidebar marks it; a terminal live in the main window shows "Active in Main window · Take control" in the detached one; the detached window reopened after a relaunch. | PASS. Take control was not clicked, and services streaming in both windows was not checked |
| 17 | Browser tab | Opens a project service (`localhost:20201`) with its page loaded; URL field navigation and Back work; reload button present. | PASS (reload not pressed) |
| 18 | Keep awake | CLI: 45m, +1h, `--json`, a time of day, off; `pmset -g assertions` showed the instance's caffeinate assertion (system + display) while on and none after off; invalid `25:99` and `0m` exit 2 with a message. | PASS. The 5-minute heads-up and the battery floor were not waited out live |
| 19 | Themes and fonts | All 11 themes apply; ⌘+ / ⌘− step the size and clamp at 8 and 24; installed monospace fonts listed (5 here) and a font + line height 1.4 applied live (rows 15 px → 21 px), then restored; Ghostty import with Undo. | PASS. Doc mismatch: the website says "Eight terminal color themes", the app has 11 |

22 features tested (some parts only by unit tests or not at all, as noted).

## Issues

### #1 Splitting while a pane is fullscreen hides the new pane and sends your typing to it — FIXED

- **Symptom:** with a pane in fullscreen, ⌘D (or a toolbar split button, or a tab dropped on an edge) splits the pane but the view stays on the fullscreen pane. The new pane is invisible and takes the focus, so the next thing you type goes into a pane you can't see.
- **Repro:** open a terminal, press Fullscreen on the pane, press ⌘D, type `git status`. Nothing shows. Press Exit fullscreen: Terminal 2 exists and its composer holds `git status`. Reproduced in test instance a and in the demo build (before server :9662), more than twice.
- **Root cause:** `TerminalView.tsx` keeps `fullscreenPaneId` while every split path calls `splitPane`, which focuses the new pane. The only effect that ended fullscreen checked whether the fullscreen pane still existed.
- **Fix:** fullscreen now also ends when the focus moves to another pane (`keepsFullscreen` in `src/components/terminal/fullscreenPane.ts`, used by the effect in `TerminalView.tsx`). Exit button and Esc are unchanged; fullscreen holds while its pane keeps the focus or nothing is focused.
- **Files:** `desktop/frontend/src/components/TerminalView.tsx`, `desktop/frontend/src/components/terminal/fullscreenPane.ts` (new), `desktop/frontend/src/components/terminal/fullscreenPane.test.ts` (new, 4 tests).
- **Verified:** live in instance a (⌘D and toolbar Split down in fullscreen show all panes with the new one focused; fullscreen otherwise holds) and in the demo build (after server :9632).
- **Video:** `/Users/gug007/Movies/explaincast/fq-agents-01-split-in-fullscreen/fq-agents-01-split-in-fullscreen.mp4`

### #2 Resume session can't find Codex or OpenCode conversations by a word with a non-ASCII capital — FIXED

- **Symptom:** a Codex thread titled "Überprüfe Zahlungen" is found by `zahlungen` but not by `überprüfe`; "Исправь оплату корзины" is not found by `Исправь`/`исправь`.
- **Repro:** seed two Codex threads with those titles in a project, open Resume session, search each word. Reproduced on the before binary twice (and again for the video screenshots).
- **Root cause:** `agent_sessions.rs` lowercases the search in Rust (full Unicode), but the Codex and OpenCode queries compare `LOWER(title) LIKE ?`, and SQLite's built-in `LOWER` folds ASCII letters only, so `Ü`/`И` stay capital and never match.
- **Fix:** register a deterministic `lpm_lower` SQL function (Rust `to_lowercase`) on the connection and use it in both queries, falling back to `LOWER` if registration fails. Enables rusqlite's `functions` feature (no new crates; `Cargo.lock` unchanged).
- **Files:** `desktop/frontend/src-tauri/src/agent_sessions_fold.rs` (new), `src/lib.rs`, `src/agent_sessions_codex.rs`, `src/agent_sessions_opencode.rs`, `src/agent_sessions_codex_tests.rs`, `src/agent_sessions_opencode_tests.rs` (one new test each), `Cargo.toml`.
- **Verified:** rebuilt instance a: `Исправь` and `überprüfe` each find their thread.
- **Video:** `/Users/gug007/Movies/explaincast/fq-agents-02-codex-search-unicode/fq-agents-02-codex-search-unicode.mp4`

### #3 After "Keep agents running", a turn that finished while lpm was closed stays "Working" forever — FIXED

- **Symptom:** quit with an agent mid-turn, choose Keep agents running, let the turn finish, open lpm: the tab still says Working, its sidebar timer keeps counting (5m+), the composer keeps the Stop button, `lpm status` says 1 running, and closing the pane warns the agent is still working.
- **Repro:** in a Claude tab send a slow task, quit → Keep agents running, wait for the turn to end, relaunch. Reproduced twice on the before binary (45 s and 6 s tasks).
- **Root cause:** `termkeep::restore_statuses` puts the saved Running status back for the adopted pane. Only the `agentturn` sweep retires a stale Running entry (after 30 s of silence, when the transcript shows the turn ended), and that sweep sleeps until `agentturn::nudge()`, which is only called when an agent reports. A turn that ended while lpm was closed never reports again, so nothing wakes the sweep.
- **Fix:** `restore_statuses` calls `agentturn::nudge()` when it restored anything.
- **Files:** `desktop/frontend/src-tauri/src/termkeep.rs`.
- **Verified:** rebuilt instance a, three runs: the saved Running entry is restored at about +3 s and retired by about +8 s; no timer, Reply/Send in the composer. A turn still running is left alone (the sweep's existing transcript check).
- **Video:** `/Users/gug007/Movies/explaincast/fq-agents-03-kept-status/fq-agents-03-kept-status.mp4`

## Open issues (the user's call)

- **Session restore: "button tabs re-run their command" isn't what happens.** A button tab (e.g. Logs) comes back as a plain shell. This is deliberate in code: `configLaunchCmds` keeps a start command only for agent CLIs, and `util.test.ts` asserts "keeps nothing for other commands, so a restart doesn't re-run them". Either the website line or the behaviour should change; I changed neither.
- **Website says "Eight terminal color themes"**; the app has 11 (8 dark + GitHub Light, Solarized Light, Claude Light).

## Smaller observations (not fixed)

- Resume session's screen-reader count says "1 sessions" (a `count()` plural helper exists).
- Closing a pinned tab shows a sticky `toast.error` with "Copy error" for what is an expected refusal.
- Two forks of the same conversation get the same label ("Add a cart total helper 2 · fork").
- Same SQLite-`LIKE` ASCII-only case folding in other areas (not this one): composer message history search (`message_history.rs`) and notes search (`notes_store.rs`).

## Not testable here, and why

- System notification banners: need a bundled, signed app.
- OSC 52 clipboard, smart copy, pasting a screenshot from the clipboard, URLs opening in the browser: would write the user's real clipboard or open their browser.
- Real image/speech generation and approval from the phone: needs the user's API keys and phone.
- Talk by voice: the VoiceToText app running is the user's own.
- Tab drag into a pane/onto an edge: needs real pointer drags (computer-use lock); covered by unit tests.
- Uploads to SSH hosts / paired computers, instance b: no second computer set up.
- Keep awake 5-minute heads-up and battery floor: not waited out.

## Checks run

- `npx tsc --noEmit` (desktop/frontend): exit 0.
- `npx vitest run src/components/terminal`: 43 files, 527 tests passed (includes the new `fullscreenPane.test.ts`).
- `cargo test --lib agent_sessions`: 40 passed (includes the two new tests), before and after rustfmt-ing them. `cargo test --lib agentturn` 18, `claude_turn` 15, `status` 235: all passed.
- `rustfmt --check` on every changed or new `.rs` file: clean (crate not `cargo fmt`-ed).
- `AWS_LC_SYS_PREBUILT_NASM=1 cargo check --target x86_64-pc-windows-gnu`: finished, exit 0 (one warning, an unused method in `ci_watch.rs`, not in a changed file).
- Headless Linux check (`cargo check --all-targets --no-default-features --features headless` in Lima): **skipped**, the `lima` lock was held by another agent for the whole session. The changed Rust is platform-neutral (SQLite function, a nudge call).
- Explaincast QA for all three videos: 0 FAIL, 0 WARN.
