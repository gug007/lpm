# Feature QA: Projects & services

Area `projects`. Feature list: `PROJECTS_AREA` in `website/app/features/_components/data-projects.ts`
(3 highlights + 22 features = 25). Tested on 2026-12-20 in this duplicate.

Setup:
- Test instances A and B ran on sandbox data (`LPM_DIR` under `~/.lpm-qa/fq/projects`, project
  folders under `/Users/Shared/lpm-qa/fq-projects`), with no daily ping and no crash reports.
- Vite was on :9601; demo servers were on :9631 (after) and :9661 (before).
- About 30 sample projects were added, one per detection stack, plus hand-made configs.
- A was the fixed build. B kept the original binary for "before" screenshots.
- Git cloning used a local bare repo served by `git daemon` on my port range.
- **AI-drafted config used a stub**, never a real model. A fake `claude` CLI (`stubbin/claude`)
  printed canned stream-json with a fixed YAML draft, and the instance was launched with it first
  on PATH. One early run picked up the real `claude` because the login-shell PATH probe timed out;
  I killed it within seconds.

## Results per feature

| # | Feature | What was tested | Result |
|---|---------|-----------------|--------|
| H1 | Automatic service detection | Added ~30 folders, one per stack (npm/pnpm/yarn/bun scripts, monorepos, Cargo, Go, Python, Rails, Django, Make/just, Docker Compose, …), and compared what was found against the docs | Pass after fix. **Issue 1** (Cargo workspace member listed twice) is fixed. Minor open item: a virtual Cargo workspace root is offered a plain `cargo run` |
| H2 | One-click start and stop | Start/Stop, the sidebar running dot, stopping a project with several services | Pass |
| H3 | Action buttons | Header buttons created from the wizard and from YAML; clicked in every run mode | Pass after fix. **Issue 2** (a new action landed first in its row) is fixed |
| 1 | Four ways to add a project | Local folder; Git clone over `git://`, including a single branch (only that branch was fetched) and a second clone under a taken name; `file://` and local paths are refused on purpose | Folder and clone pass. SSH not tested (Lima lock held). Templates: see row 2 |
| 2 | Project templates | Looked for a template entry in Add a project and in Settings | **Open (your call):** the template UI was removed (`GeneratorList` went in 87e2e49ac and c75860594); `runGenerator` and the store's template hydration remain as dead code. The website still promises templates and a built-in Next.js one |
| 3 | Services keep running after you quit | Quit the instance but kept the session daemon, then relaunched: services were still up and their output was kept | Pass |
| 4 | Profiles | Created profiles and started exactly a profile's set | Within a session: pass. **Open:** after a relaunch, plain Start ran every service instead of the last-used profile. The choice lives only in frontend memory, while the website says "Start remembers the profile you used last" |
| 5 | Toggle single services | Started and stopped one service while others kept running; dependencies started first, in order | Pass |
| 6 | Live output with real ports | Per-service output tabs, the All tab, and real ports compared with configured ports (20142/20143 against configured 20140) | Pass. Ports update once the window is visible; the poller pauses on hidden windows by design |
| 7 | Port conflicts, explained | A real listener (python) on a service's port, and another lpm project holding the port: the dialog names the holder and PID, and Stop & start works | UI: pass. **Open:** `lpm start` (CLI) skips the port check, so the service crashes with EADDRINUSE while `lpm list` still shows the project running |
| 8 | Open in the browser | Right-click menu entries for each detected port | Pass |
| 9 | Four ways to run an action | Pop-up; background card (timer, Output, Copy, and Cancel, which kills the process); reused terminal (clicked twice); typed into the current terminal | Pass |
| 10 | Suggested actions | Suggestions from package.json (right package manager), Cargo, Python, Makefile, justfile | Pass |
| 11 | Inputs and confirmations | Input dialog (values passed with no shell expansion); confirm prompt on Deploy; split-button child | Pass. The input order follows the documented key-order rule |
| 12 | Shortcuts, menus, and colors | Shortcut on a top-level action and on a nested child; emoji and color; nesting through the drop handler's store call | Pass. A real mouse drag was not done (needs computer use) |
| 13 | Mini apps | `app:` with a page and `data:` file: own tab (`view=tab`, project), hover card with `lpm.data` | Pass after fix. **Issue 3** (the editor flagged `app:` / `type: app`) is fixed. Not tested: clicking `lpm.run` inside the native page (needs computer use) |
| 14 | AI-drafted config and actions | Generate with AI using the stub: review diff, warning that a service will be lost, Apply & Save | Pass after fix. **Issue 4** (the draft renamed the project and cut it from its folder) is fixed |
| 15 | Form or source editor | Added a service in Form and checked the file and the YAML view; edited YAML and checked Form; Discard; config-error screen (line number, Go to line, Fix with AI, Retry); ⌘S | Pass. Both editors write the same file |
| 16 | Personal, team, and global setups | `global.yml` actions appear in every project; a repo `.lpm.yml` service starts with its env (`FROM_TEAM=1`); repo actions run on an explicit click (only automatic commands wait for trust) | Pass |
| 17 | Open in your editor | Open with lists only installed apps (iTerm found in `~/Applications`) | Pass |
| 18 | Customizable project rows | Everything preset (branch, changes, ports, version), back to Classic | Pass. "Changes: none here" was lazy loading and filled in |
| 19 | An About for each copy | About set through the CLI; link icons with "+1" overflow | Pass |
| 20 | Folders and work statuses | Built-in and custom-emoji statuses with a note; create, collapse and expand a folder | Pass |
| 21 | Archive a project | Archive stops services; Archive view shows size and rebuildable space; Free 20 MB dialog; Open without unarchiving ("From the Archive" section and banner); Unarchive | Pass |
| 22 | Fast switching | ⌘1/3/5, ⌃Tab, ⌘B | Pass |

## Issues fixed

### 1. A Cargo workspace member in a conventional folder was detected twice
- **Symptom:**
  - Adding a virtual Cargo workspace with `members = ["cli", "server"]` reported
    "Found 3 services: cli, server, server-2".
  - `server-2` ran `cargo run` inside `server/`, the same program as `server` (`cargo run -p server`).
  - Starting the project ran that program twice.
- **Repro:**
  - (1) In the app: add `rust-ws` (root Cargo.toml has `[workspace]` only; `cli/` and `server/`
    each have a binary).
  - (2) The new unit test failed on the original code with
    `["api-server","cli","worker","server","worker-2"]`.
- **Root cause:**
  - `detect_services` lists the root's `cargo run -p` members.
  - It also scans conventional subfolders (`server/`, `apps/*`, `services/*`, …) on their own,
    so a member there was found a second time.
- **Fix:**
  - `stacks::cargo_workspace_members` lists a virtual workspace's member folders, and
    `detect_services` drops the `cargo` service found in such a folder.
  - A package root (`[package]` plus `[workspace]`) still keeps its members' own binaries.
  - Files: `desktop/frontend/src-tauri/src/detect/stacks.rs`, `detect/mod.rs`, `detect/tests.rs`
    (2 tests).
- **Checks:**
  - `cargo test --lib detect::`: 45 passed.
  - Live in the fixed build: "Found 2 services: cli, server".
- **Video:** /Users/gug007/Movies/explaincast/fq-projects-01-cargo-members/fq-projects-01-cargo-members.mp4

### 2. A new action from the wizard landed first in its row
- **Symptom:**
  - In a header row whose buttons have no `position`, a new action from the + Action wizard showed
    first, ahead of Claude, Codex and the rest.
- **Repro:**
  - (1) storefront: "Build all" was saved with `position: 8` and shown first.
  - (2) docs-site: "Smoke test" was shown first.
- **Root cause:**
  - `nextPosition` gives the new action a position past the row's length.
  - Positioned items always sort before unpositioned ones (`comparePosition` / `sort_action_names`),
    so it sorted first.
- **Fix:**
  - Right after the wizard writes the action, `placeNewActionLast` moves it to the end of its row
    with the same `applyMove` / `reorderActions` path a drag uses (new `moveToEnd`).
  - Like a drag, this writes positions for that row into the personal file.
  - Files:
    - `desktop/frontend/src/components/actionsDndLayout.ts`
    - `desktop/frontend/src/store/placeNewAction.ts` (new)
    - `desktop/frontend/src/components/project-detail/ActionWizard.tsx` (`onCreated` prop)
    - `desktop/frontend/src/components/ProjectDetail.tsx`
    - tests in `actionsDndLayout.test.ts` and `actionsLayoutModel.test.ts`
- **Checks:**
  - vitest on those files: pass.
  - Live: docs-site's header reads Claude, Codex, htop, Team build, Where am I, Smoke test.
- **Video:** /Users/gug007/Movies/explaincast/fq-projects-02-new-action-order/fq-projects-02-new-action-order.mp4
  (an idea page from real screenshots; the demo sample doesn't reproduce this, since its buttons
  all carry positions).

### 3. The config editor flagged mini apps as invalid
- **Symptom:** in the YAML source editor:
  - `app:` on an action showed "Property app is not allowed."
  - `type: app` showed "Value is not accepted".
  - The CLI and backend accept both. This is visible in the demo's own sample (saas-app's Revenue).
- **Repro:**
  - (1) storefront's `stats` mini app.
  - (2) payments-api's `board` (`type: app`), and the demo build on :9661.
- **Root cause:** the editor's JSON schemas didn't know the mini-app field or the `app` type.
- **Fix:**
  - Added an `app` property (boolean, page path or popup-style map: html, data, title, refresh,
    cache) to actions and terminals.
  - Added `"app"` to the type enum in all three schemas.
  - Files:
    - `desktop/frontend/src/schemas/project-config.schema.json`
    - `repo-config.schema.json`
    - `global-config.schema.json`
    - `configSchema.test.ts`
- **Checks:**
  - `vitest src/schemas/`: 29 passed.
  - Live: no markers in the instance; the demo on :9631 shows none and :9661 still shows the warning.
- **Video:** /Users/gug007/Movies/explaincast/fq-projects-03-mini-app-schema/fq-projects-03-mini-app-schema.mp4

### 4. An AI-drafted config renamed the project and cut it off from its folder
- **Symptom:**
  - Generate with AI → Apply & Save wrote the draft whole.
  - A draft with another `name:` and no `root:` turned `aigen-demo` into a project called
    `placeholder` with no folder.
  - `lpm config validate` then reports "config: set either root or ssh".
  - Separately, deleting `root:` by hand in the YAML editor showed a "Missing property root"
    warning but saved anyway.
- **Repro:**
  - (1) Stub draft with `name: placeholder` and no root → Apply & Save.
  - (2) Hand-deleted `root:` in shop-feature's YAML → Save.
- **Root cause:**
  - Nothing kept the project's own identity (name, root, ssh) when a draft came back.
  - `write_project_config` didn't refuse a save that drops both root and ssh.
- **Fix:** new `config::identity`:
  - `keep_identity` makes `generate_project_config` keep the current name, root and ssh, and drops
    any the draft wrote.
  - `refuse_losing_place` makes `write_project_config` refuse a save that would leave a project
    with a folder (root or ssh) without one. The error shows inline with Fix with AI.
  - Files:
    - `desktop/frontend/src-tauri/src/config/identity.rs` (new, 4 tests)
    - `config.rs`
    - `config_cmds.rs`
    - `aigen.rs`
- **Checks:**
  - `cargo test --lib -- config::identity config_cmds aigen:: detect::`: 68 passed.
  - Live: the review keeps `name: aigen-demo` and its root; a hand-removed root is refused and the
    file on disk is unchanged.
- **Video:** /Users/gug007/Movies/explaincast/fq-projects-04-ai-draft-keeps-folder/fq-projects-04-ai-draft-keeps-folder.mp4
  (the narration says a stand-in agent wrote the draft).

## Checks run

- `cargo test --lib detect::`: 45 passed.
- `cargo test --lib -- config::identity config_cmds aigen:: detect::`: 68 passed.
- `rustfmt --check` on the changed Rust files: clean (`cargo fmt` not run on the crate).
- `npx tsc --noEmit`: clean.
- Full `npx vitest run`:
  - 1095 files and 8781 tests passed.
  - An earlier run had one file fail on a Monaco import that timed out under load; it passed on
    the rerun.
- `AWS_LC_SYS_PREBUILT_NASM=1 cargo check --target x86_64-pc-windows-gnu`: finished. Its only
  warning (`ci_watch.rs` `summary` unused) predates this work.
- Desktop debug build: built and run live.
- **Skipped:** the headless Lima check (`cargo check --all-targets --no-default-features --features headless`).
  The `lima` lock was held by the devices QA from 15:21.

## Open issues (not fixed; your call)

1. **Last-used profile isn't remembered after a relaunch.** It lives only in frontend memory.
   The website says "Start remembers the profile you used last". Either persist it (per project)
   or soften the copy.
2. **Project templates are gone from the UI** while the website promises them, including the
   built-in Next.js template.
   - `GeneratorList` was removed in 87e2e49ac / c75860594; `runGenerator` is now dead code.
   - Decide whether to bring the UI back or remove the copy and the code.
   - If it comes back: `runGenerator` ignores the name `CreateProject` returns (`name-2` when the
     name is taken).
3. **`lpm start` (CLI) skips the port-conflict check** the app does. The service then crashes
   with EADDRINUSE while `lpm list` shows the project as running.
4. **A virtual Cargo workspace root gets a `cargo run` suggestion** that can't run there (minor).
5. **lpm Link parity for new actions:**
   - A phone-added action (`config_edit::save_action`) gets no `position`, so it sorts
     alphabetically among the unpositioned buttons.
   - The desktop now puts a new action last in its row (issue 2).
   - Bringing the phone in line means a reorder after `saveAction`. I left it so I wouldn't change
     lpm Link without a simulator check.
6. **`lpm ports` labels another lpm instance's ports as "lpm itself"**. This was only seen with
   several instances on one Mac (a test-rig artifact; low priority).

## Not tested

- **SSH projects** (one of the four ways to add a project): the `lima` lock was held by another QA
  area the whole time.
- **Clicking `lpm.run` inside a mini app's native page**, and **a real mouse drag** to nest
  actions: both need computer use. The store path the drop calls was tested instead.
- **Project templates**: no UI to test (open issue 2).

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
