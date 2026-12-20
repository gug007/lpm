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
