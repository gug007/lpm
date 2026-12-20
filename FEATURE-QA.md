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

---

# Feature QA — Across devices

Area: "Drive projects on another computer, a server, or over SSH" (`DEVICES_AREA` in
`website/app/features/_components/data-devices.ts`): 3 highlights + 14 features = 17.

Setup: two debug instances of this duplicate, A and B (own `LPM_DIR`s, sandboxed
`CLAUDE_CONFIG_DIR`/`CODEX_HOME`, ping and crash reports off), paired only with each other.
The `lpm-linux` Lima VM (Ubuntu 24.04, ARM64) served as the Linux host and SSH target, reached
through a private SSH config. Tab sharing used a local relay (`wrangler dev` on :8798). All
fixes are uncommitted.

## Features

| Feature | What I tested | Result |
| --- | --- | --- |
| Connect computers | Paired A and B. B's projects showed in A's sidebar. From A: started B's services (B's CLI showed 2/2 running), opened a terminal on B and ran commands from the composer, ran B's actions (Greet with unicode and quoted inputs, Lint in the background, Deploy with its confirm), opened B's uncommitted-changes review | Pass |
| A Linux host from one SSH string | + → Server → `lpm-linux`: Reached → Checked (Ubuntu · ARM64) → Paired. Added `notes-app` on the host through the folder browser. From A: started a service (curl answered on the host), ran an action, opened a terminal, uploaded files. Quit A: the host's service kept running and the agent's state was kept. A fresh install on ARM is refused clearly (prebuilt hosts are amd64 only), so the host was a self-built ARM bundle | Pass |
| SSH projects | Added an SSH project for a VM folder using the config alias (User is required, which is fine). Opened terminals, added a declared service and an action, ran them | Pass. The Port field is saved as 22 when left blank, but the connection still used the SSH config's port. One "ControlSocket already exists" warning from two ssh processes racing for the shared master did not come back in 2 retries, so it isn't counted |
| Share a tab with anyone | Shared a terminal from A through the local relay. Joined from a headless browser and from lpm on B. Tested approval, watch-only vs Can type (typing only works after Can type), Ask to type from B, unicode and emoji names, Stop sharing (both guests see it end) | Pass. Once, a browser guest's terminal was scrolled 87 px, hiding the top rows. It didn't come back without clicks, and I couldn't reproduce it from typing or clicking alone, so it isn't counted |
| Pair the way that suits you | Pasted an invite. Nearby Mac with a 6-digit code (both sides showed the same code). Typed address, port and code by hand, including a lowercase code with no dash and a retry after a failed attempt | Pass after fix #1 (wrong-code message) |
| Pinned, revocable connections | "Stop it opening this Mac…" on B revoked A on both sides. Pinning: a third instance on B's address and port was refused ("that machine's identity changed — remove it and pair again"), shown in A's sidebar. Restoring B: A reconnected by itself | Pass |
| Away from home with Tailscale | Opened Built-in Tailscale → Set up: the 3-step card and "Sign in with Tailscale" show. "Not now" dismisses it. "Same network" shows Ready | Partly tested: no sign-in (see Not testable) |
| Sync to this computer | Synced B's `storefront` to A as `storefront-sync`. Uncommitted edits, new commits and a branch switch on B arrived within 1–2 s. Tested the sidebar mark and hover card, and Pause/Stop/Remove in the menu. Your own change in the copy is set aside once and stays recoverable. Paired again from another address | Pass after fixes #3 and #4 |
| Config sync between computers | First sync: preview, newer copy wins, backup taken first, each Mac's own keys kept. Switch on: an edit to A's global config reached B in about 6 s. Switch off: the next edit stayed on A. A mismatch between the two sides' switch settles on reconnect, as designed | Pass |
| SSH port forwarding | A declared port (21810, held on the Mac by Lima) was forwarded to a free local port. An undeclared port (21811) showed up as a suggestion. Clicked it. Asked for a busy local port by hand | Pass after fix #2 |
| SSH that reconnects | Cut the link 3 ways: `ssh -O exit` on the master, then twice by killing the server-side sshd session. Each time the terminal showed "Connection lost — reconnecting…" and came back with a fresh shell (PID 48645 → 50114 → 51161) | Pass |
| Files to remote terminals | Uploaded files with spaces and unicode in their names to a terminal on paired Mac B, an SSH project and the Linux host. Paths were pasted quoted, and SHA-1 hashes matched every time | Pass |
| Server alerts on your computer | Replayed an agent going Working → Needs you → Done in a host terminal and in an SSH project terminal (no real agent). A played a chime for each (afplay children of A's PID) and showed the ✓ in its sidebar | Pass |
| Manage Linux hosts | Connections row: status, latency, version, disk space. Reinstall skills there (SKILL.md updated). Rename, Disconnect. "Remove lpm from this host…" with "also delete its data": requires typing the host name, then removes /opt/lpm, the units, /etc/lpm and the data, and A drops the host | Pass. Reinstall lpm there says "That lpm release isn't signed", because the latest public release (0.7.96) has no `.sig` yet; signing is newer than that release. This is expected against a dev build. Note: reinstall/update has no arch check, so on a self-built ARM host it would try the amd64 tarball |
| Remote folders in your editor | Checked the command lpm builds (`vscode-remote://ssh-remote+…` with `--folder-uri`) against the code and `remotessh.rs` unit tests | Not run live (would open your real editor) |
| Take control | Same terminal open on A and B. Claimed from A, so B showed "Active in FQ Devices A · Take control". Took control on B, so A showed "Active in FQ Devices B" | Pass |
| Continue on another computer | Marked a tab as a Claude session: its menu offers "Continue on → FQ Devices B". Ran the handoff unit tests (`cargo test handoff claude_session_move agent_handoff`: 24 passed; `sessionHandoff.test.ts`: 14 passed) | Menu tested live; the move itself through unit tests only (see Not testable) |

## Issues fixed

### 1. A mistyped pairing code is called a used or replaced invite
- Symptom: typing a wrong code on "Enter details manually" says "That invite didn't work: it
  was already used, or a newer one replaced it. Create a new invite on that Mac.", while B's
  invite is still waiting, unused.
- Repro: B → Add Mac… → Create invite. A → Add Mac… → Enter details manually → B's address
  and port, code `0000-0000` → Connect. Reproduced 2 times.
- Root cause: the host answers every refused code with the same "pairing rejected", so the
  client has to guess the cause. Its message named only "already used" and "replaced", and
  left out the likeliest one, a typo.
- Fix: `desktop/frontend/src-tauri/src/peerclient.rs` (`refusal_message`). The message now
  says the code may be mistyped, already used, or replaced, and to check it or create a new
  invite. The existing test asserts the new wording.
- Checks: `cargo test first_successful` passed. Verified live: the new message showed, then
  the right code paired.
- Video: /Users/gug007/Movies/explaincast/fq-devices-01-wrong-code/fq-devices-01-wrong-code.mp4

### 2. Clicking a port suggestion reports a forward that never opened
- Symptom: with localhost:21811 already taken on the Mac by another program, clicking the
  "remote :21811 → localhost:21811" suggestion showed "Forwarded :21811 →
  http://localhost:21811". No ssh tunnel was opened, and the suggestion stayed.
- Repro: SSH project; run a server on an undeclared port that is busy locally; Ports →
  click the suggestion; `lsof` shows no lpm tunnel for it. Reproduced 2 times.
- Root cause: a plain click passed the remote port as an explicit local port, which skips
  the backend's free-port fallback. The backend didn't check that an explicitly requested
  local port was free, and its readiness check only dials the port, so the other program
  answering there passed for the tunnel.
- Fix: `src/components/project-detail/PortsPopover.tsx` (a plain click sends no local port,
  so lpm picks one). `src-tauri/src/portforward.rs` (`local_port_for`: no local port asked
  for means the remote port if it is free here, else any free one; a requested port that
  is busy is refused with "localhost:N is already in use on this Mac"). New tests:
  `PortsPopover.test.tsx` (2) and `a_taken_local_port_is_refused_when_asked_for_and_avoided_when_not`.
- Checks: vitest passed and the cargo test passed. Verified live: the click forwarded to
  localhost:55133 with a real ssh tunnel serving the remote page, and asking for :21811 by
  hand gives the new error.
- Video: /Users/gug007/Movies/explaincast/fq-devices-02-port-suggestion/fq-devices-02-port-suggestion.mp4

### 3. Sync to this computer sets the copy aside on every update and loses your set-aside change
- Symptom: while B's project had uncommitted edits, every update to A's synced copy showed
  "Replaced local changes in storefront-sync", although nothing in the copy had been changed
  on A. Each one overwrote the single recovery ref (`refs/lpm/discarded/<id>`), so a real
  local file set aside once was gone from it after the next update.
- Repro: sync a project with uncommitted edits; create `src/mine.txt` in the copy; edit on B
  twice. After the second edit, `git show refs/lpm/discarded/<id>:src/mine.txt` fails.
  Reproduced more than 2 times.
- Root cause: the receiving run moved the "what the last run landed" ref to the incoming
  state before checking the folder for the user's own work. So the mirrored edits still in
  the folder read as local changes, and every run set them aside over the one recovery ref.
- Fix: `src-tauri/src/gitbringrun.rs` (`land`/`make_room`: check the folder first, then move
  the ref). New tests: `the_other_macs_uncommitted_edits_are_not_taken_for_local_ones` and
  `local_work_set_aside_once_survives_the_next_run`. Both fail with the old order.
- Checks: gitbringrun, gitbring, gitfollow, gitsync and gitworkstate tests passed. Verified
  live: three edits on B arrived with no notice and the ref untouched. A real local file gave
  one notice and was still recoverable after the next update.
- Video: /Users/gug007/Movies/explaincast/fq-devices-03-follow-replaced/fq-devices-03-follow-replaced.mp4

### 4. Pairing again from another address stops synced copies for good
- Symptom: after pairing A with B again over a different address, B got a new ID on A and
  A's synced copy kept the old one. It stopped updating, its card said "Trying again … unknown
  peer", it moved out from under B in the sidebar, and edits on B never arrived.
- Repro: sync a project from B; on B create an invite; on A pair again by typing B's other
  address (for example the LAN IP instead of 127.0.0.1) and the code. `follow.json` keeps
  the old ID with `lastError: "unknown peer"`. Reproduced 2 times (c2dfe98f → 1fef7578,
  1fef7578 → be411e43). Pairing again over the same address keeps the ID and is fine.
- Root cause: the host keeps a Mac's ID only when the pairing Mac names its previous record
  (`replaces`), which it finds by certificate or address. A manual pairing over another
  address has neither, so the host mints a new ID. A then drops the old record for the same
  machine (`keep_newest`) and carries over its config sync choice, but not the follows keyed
  by the old ID.
- Fix: `src-tauri/src/gitfollowstore.rs` (`carry_over`: moves that Mac's follows to the new
  ID, along with each copy's per-Mac refs, so the next run doesn't set the copy aside).
  `src-tauri/src/peerclient.rs` (`keep_newest` calls it for every record it replaces and
  wakes the follow engine). New tests: `a_mac_paired_again_keeps_only_its_own_follows` and
  `a_copys_refs_move_to_the_new_slug`.
- Checks: gitfollowstore tests passed (5). Verified live: after pairing again from the other
  address (be411e43 → b44b002d), the follow and its ref moved, the copy is back under FQ
  Devices B with "Up to date", an edit on B arrived within 15 s, and there was no notice and
  nothing set aside.
- Video: /Users/gug007/Movies/explaincast/fq-devices-04-repair-follow/fq-devices-04-repair-follow.mp4

## Checks

- `npx tsc --noEmit` (desktop/frontend): clean.
- `npx vitest run src/components/project-detail/PortsPopover.test.tsx src/peer/hostSkills.test.ts src/sessionHandoff.test.ts src/demo/defaults.test.ts`: 31 passed.
- `cargo test --lib -- gitfollow gitbring gitsync gitworkstate peerclient portforward`: 142 passed. `cargo test --lib -- handoff claude_session_move agent_handoff`: 24 passed.
- `AWS_LC_SYS_PREBUILT_NASM=1 cargo check --target x86_64-pc-windows-gnu`: passes. Its one warning, in `ci_watch.rs`, was already there.
- `cargo check --all-targets --no-default-features --features headless` on Linux (Lima): passes, before and after fix #4. All its warnings are in files I didn't touch.
- rustfmt on my lines only. `peerclient.rs` keeps its 4 earlier rustfmt diffs (not mine). No `cargo fmt`.
- No new Tauri commands, no `cli/` changes, nothing the phone shows (follows and port forwarding are desktop only), so lpm Link, the CLI and demo answers needed no change.

## Open issues and notes (no fix)

- "Sync to this computer" in a dev build: the dialog fails with `.git/info/exclude: File
  exists`. React StrictMode runs its mount effect twice, so two `git init`s race in the same
  new folder. Production runs it once, so it isn't counted. Note that the backend doesn't
  guard against two starts for the same project at once. I saw this only through StrictMode.
- Reinstall/update of a Linux host doesn't check the architecture, and would fetch the amd64
  tarball onto an ARM host. Fresh installs do check.
- The SSH project form saves `port: 22` when Port is left blank. It didn't override the SSH
  config's port in my tests, but it reads as if it would.
- An "unknown peer" follow is shown as "Trying again" for as long as it lasts. Fix #4 removes
  the case I found. I didn't check what a follow shows after its Mac is disconnected.

## Not testable here

- Tailscale sign-in and reaching a Mac over the tailnet: needs a Tailscale account. Your
  real tailnet is off-limits. Only the setup card was tested.
- Continue on another computer, the move itself: the receiving side writes the Claude
  transcript into a Claude config folder and starts `claude --resume` (Codex/OpenCode: a new
  agent tab), which could reach your real `~/.claude` and spend your plan. Covered by unit
  tests and the live menu.
- Remote folders in your editor: launching would open your real editor. Covered by code
  reading and `remotessh.rs` tests.
- A fresh Linux host install from a release: the VM is ARM, and releases are amd64 only. I
  used a self-built ARM host.
