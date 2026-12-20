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
