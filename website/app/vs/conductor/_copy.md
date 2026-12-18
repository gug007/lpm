# /vs/conductor — Content & Copy Plan

Page route: `/vs/conductor`
Target primary keyword: **conductor alternative** (plus `conductor alternative windows`,
`conductor alternative linux`, `open source conductor alternative`)
Intent: someone running Claude Code or Codex in Conductor (conductor.build) who wants it on
Windows or Linux, wants the dev servers handled too, or is unsure about Conductor after it
joined Meta in November 2026 (its own word is "joining"; the footer reads "© 2026 Meta").

**Angle:** Conductor organizes the agents; lpm organizes the project they work in. Written in
Conductor's own vocabulary (workspace, setup script, Run button, Files to copy,
`.worktreeinclude`, `CONDUCTOR_PORT`, Nonconcurrent run mode, routines, remote control,
Conductor MCP) so it doesn't repeat a sibling /vs page. Three rows are conceded to Conductor and
the page says so in the matrix description, the FAQ and the migration section.

**The Meta deal, as of 2026-12-08:** announced November 4, 2026 (Conductor's
`/announcement`, changelog 0.93.0); the first post said Conductor Cloud would shut down within
weeks. Changelog 0.94.2 (November 13): "Conductor isn't shutting down. It's back, and we're
building again." 0.104.0 shipped December 4. The site header reads "Building Conductor at
Meta". The page must never say Conductor is shutting down or that its cloud is gone. Re-read
the changelog before touching that FAQ answer.

**Prices are deliberately absent.** `conductor.build/pricing` 308-redirects to the homepage
since the deal; a third-party "$50/mo Pro" figure is unverifiable now. The only plan facts on
the page are "cloud workspaces on Pro, Teams and Enterprise" (Cloud FAQ) and "routines run in
the cloud, only for pro/team users" (changelog 0.85.0).

---

## 1. Metadata

```ts
title: "Conductor Alternative for Mac, Windows & Linux"   // 46 chars, 52 with " — lpm"
description: "Conductor runs only on a Mac. lpm gives each Claude Code or Codex agent its own checkout on macOS, Windows or Linux, and can start the dev servers it needs."   // 156 chars
```

Structured data: `webPageJsonLd` (about: Conductor alternatives, parallel coding agents,
Claude Code on Windows and Linux, Git worktrees for AI agents, local dev services;
`dateModified: CONDUCTOR_FACTS.checked`), `breadcrumbJsonLd`, `screenRecordingJsonLd("start-project")`.
`FAQPage` comes from `components/vs/faq.tsx`. No HowTo, Review, Product, aggregateRating or
page-level SoftwareApplication.

OG card: eyebrow `Conductor alternative · Mac, Windows, Linux`; `alt` is the H1.

## 2. Section order

`ComparisonHero → ComparisonBasis → QuickAnswer → Checkouts → SectionVideo("start-project") →
Matrix (#matrix) → Migrate → WhenToPick → DemoSection → Faq → RelatedPages → Cta`

- **Checkouts** (`_components/checkouts.tsx`): worktree vs full copy, and the ports concession
  in the panel ("Ports are where Conductor is ahead").
- **Migrate** (`_components/migrate.tsx`): one `~/.lpm/projects/shop.yml` block (services,
  `portConflict: free`, `worktreeFiles`) and nine Conductor → lpm equivalents, closing on the
  two things with no counterpart.
- **Demo** (`_components/demo-tour.ts`): start → agent → prompt → review → commit → worktree.
  The worktree step is last because a worktree starts from the commit, so a review inside it
  would be empty.
- `SectionVideo` uses `start-project` (no other child page uses it); cmux has
  `agent-duplicate-fanout`, iTerm2 `duplicate-project`, tmux `add-project`.

## 3. Matrix

Eighteen rows. Three go to Conductor: rows 5 (ports), 11 (hosted workspaces), 12 (teammates
in one workspace). Row 9 (line comments) stopped being Conductor's on 2026-12-12, when lpm
0.7.88 added diff comments. Every surface that repeats the count (matrix description, FAQ
"Three things", Migrate's closing line naming the one with no counterpart)
must agree. No label repeats a label on another /vs page (checked against the iterm2, tmux,
cmux matrices and the hub's `tool-matrix-data.ts`).

## 4. Claims table: lpm

Paths are relative to the repo root.

| Claim as it ships | Where | Cited at |
| --- | --- | --- |
| macOS 12+, Windows 11 x64, x86-64 Linux (.deb/.rpm/AppImage), Windows and Linux in beta | matrix 1; FAQ 3; QuickAnswer | `website/lib/app-facts.ts` (`OPERATING_SYSTEMS`); `website/app/features/_components/requirements.tsx:27-40` |
| A worktree is `git worktree add -b <branch> <root> HEAD`, on a branch named for the copy | matrix 2; Checkouts | `desktop/frontend/src-tauri/src/projects_crud.rs:621-637` (`create_linked_worktree`), `:917` (`worktree_branch_name`) |
| A full copy is the folder on disk with its own Git repository; uncommitted edits stay unless stripped | matrix 2; Checkouts | `projects_crud.rs:512` (`cp_clone`); `cli/src/main.rs:466-471` (`--exclude-uncommitted` / `--include-uncommitted`) |
| 1–50 copies at once, the prompt queued in each, `--run codex` | matrix 3; QuickAnswer CodeBlock; verdict card; Migrate | `cli/src/main.rs:438-519` (`count` 1..=50, `--run`, `--command`, `--prompt`); `desktop/frontend/src/components/BulkDuplicateDialog.tsx:56` (`MAX_COUNT = 50`); `codex` is a first-launch action, `desktop/frontend/src-tauri/src/config.rs:4337` |
| A new worktree brings `.env`, `.env.*`, `*.local`, `.key`, `.pem`, credentials/secrets files by default; each can be copied or symlinked; `worktreeFiles: {}` brings nothing | matrix 4; Checkouts; Migrate | `desktop/frontend/src-tauri/src/worktree_files.rs:1-10`, `:75-92` (`looks_local`), `:218-235` (`bring`); called from `projects_crud.rs` `run_worktree_duplicate`; UI `desktop/frontend/src/components/WorktreeFilesRow.tsx` |
| Install dependencies runs npm/yarn/pnpm/bun install in the copy | Checkouts; Migrate | `projects_crud.rs` `run_worktree_duplicate` (`reinstall_deps` → `package_manager_of` → `run_install`) |
| Ports are checked at start with ask / free / fail per service; with `copyPorts` on (off by default) each copy's ports move up 100 per copy and services get `PORT` | matrix 5; Checkouts panel; FAQ 4 | `lpm-config/references/core.md` (Ports in copies); `desktop/frontend/src-tauri/src/copyports.rs`; `desktop/frontend/src-tauri/src/ports.rs:1-8`, `:407-413` (`resolve_port_conflict` → `free_port`); `desktop/frontend/src/store/app.ts:1192-1216` (fail → error, free → freed, ask → prompt); `config.rs:1049-1052` (`port`, `portConflict`) |
| `port` is a label; the service needs its own `PORT` env to move | Checkouts panel | `config.rs:1053` (`env` map on `ServiceFull`); a copy's own config wins over its parent's, `config.rs` `merge_parent_services_profiles` |
| A copy inherits the parent's services, profiles and actions | Checkouts body; hero description | `config.rs` `merge_parent_services_profiles` (doc comment: actions already inherit) |
| Named services and profiles, each started, stopped or restarted alone | matrix 6; Migrate | `config.rs:1341` (`profiles`); `cli/src/main.rs` `service` subcommand |
| Presets for Claude Code, Codex, Gemini CLI, OpenCode; any CLI in a tab | matrix 7 | `desktop/frontend/src/types.ts:642` (`AICLI`), `:693-727` |
| Working / Needs you / Done / Problem for Claude Code, Codex, Gemini CLI, Cursor CLI, OpenCode and omp, on the tab and in the sidebar | matrix 8; verdict card; QuickAnswer | `desktop/frontend/src-tauri/src/hooks/mod.rs:51-58` (six agents); `website/lib/app-facts.ts` (`STATUS_AGENTS`) |
| Comment on changed lines, then send every comment to one of the project's agents as one message (since 0.7.88, 2026-12-12) | matrix 9 | `desktop/frontend/src/reviewComments.ts:1`; `components/review/DiffLineComment.tsx`; `components/review/ReviewCommentsBar.tsx:37` |
| Commit, push and open a GitHub PR or GitLab MR, text drafted by the agent CLI | matrix 10 | `desktop/frontend/src-tauri/src/git.rs:1488-1494` (`gh pr create`, `gitlab_mr::create`) |
| No hosted workspaces; a Linux server or another computer of yours can be the host | matrix 11; FAQ 4 | `desktop/frontend/src-tauri/src/peer.rs`, `peerclient.rs`; `website/app/run-claude-code-on-a-remote-server` |
| Share one terminal tab by link; a guest types only while the host allows it | matrix 12; FAQ 4 | `desktop/frontend/src-tauri/src/tabshare.rs:1-9` |
| Automations on your own machine: schedule, failed CI, crashed service, finished agent | matrix 13; Migrate; WhenToPick | `desktop/frontend/src-tauri/src/jobs.rs:1-5`; `website/lib/app-facts.ts` `FEATURE_LIST`; `cli/src/main.rs:118` (`Automations`) |
| lpm Link on iPhone, iPad and Android, free | matrix 14; Migrate; WhenToPick | `website/lib/app-facts.ts` (`PHONE_APP_DEVICES`); `website/lib/links.ts` store URLs |
| The lpm CLI over a local socket, `--json` on most verbs, no key | matrix 15; Migrate | `desktop/frontend/src-tauri/src/socketsrv.rs:1-38`; `cli/src/control.rs` |
| `lpm worktree --issue N`: branch named from the issue, its PR closes it, the issue is the prompt unless `--prompt` | Migrate | `cli/src/main.rs:510-514` |
| An optional committed `.lpm.yml` carries services, profiles and actions | matrix 16; WhenToPick | `config.rs:2278-2290` (`load_repo_yaml`; actions read by `resolve_action_map`), `:2300-2321` |
| Only the agent CLIs need a sign-in; GitHub only for pull requests | matrix 17 | PR path above is the only `gh` call in the commit flow |
| MIT, every feature free | matrix 18; FAQ 5; Cta | `LICENSE:1` |

## 5. Claims table: Conductor

All read on 2026-12-08 from the `CONDUCTOR_FACTS.sources` in `website/lib/rival-facts.ts`.

| Conductor claim | Source |
| --- | --- |
| Mac only; "Conductor is not available for Windows or Linux yet", with a waitlist form | install guide |
| Setup script after a workspace is created; actions behind the Run button; archive script; Concurrent / Nonconcurrent run mode ("Starting an action stops actions running in the repository's other workspaces") | scripts reference |
| `CONDUCTOR_PORT`: "First port in a range of 10 ports assigned to a local workspace" | workspace variables |
| Worktrees start with tracked files only; Files to copy defaults to `.env*`; `.worktreeinclude` or repo settings replace the default | Files to copy page |
| "Comments can point at changed lines"; comments go to the agent | diff viewer docs |
| Cloud workspaces "available to users on Pro, Teams, or Enterprise plans"; Pro also brings "the Conductor API" and "shared workspaces with other Pro users", Team brings Multiplayer | Cloud FAQ |
| Conductor API in beta with an API key, to "Drive Conductor cloud workspaces programmatically over HTTP" (cloud only, so a paid plan); `conductor` CLI (`conductor routine create`); Conductor MCP server | API docs; changelog 0.82.0 |
| Claude Code, Codex, Cursor, OpenCode, Muse Code and Antigravity; "Bring your own subscriptions and keys"; multiplayer: share a workspace link, see who is active, prompt together; cloud microVMs | homepage |
| Setup checks need GitHub (`gh auth status`) and an agent login | install guide |
| iOS app (0.90.0, works with cloud workspaces); remote control of the Mac's local workspaces from it (0.92.0); routines "only available to pro/team users" (0.85.0); runs on Electron instead of Tauri since 0.95.0; "matrix-style workspace status indicator" (0.90.0); completion sounds (0.93.0); 0.104.0 on December 4, 2026 | changelog |
| Joining Meta; "Conductor will keep working as normal"; "Plans have changed! We'll still be developing Conductor." | announcement; changelog 0.94.2 |
| No public source: no official repository on GitHub, no licence statement on its site | GitHub search, 2026-12-08 |

Where Conductor documents nothing (fan-out of one prompt in the app, restarting one process),
the cell names what it does instead or says "not documented"; never a bare ✗.

## Live demo in place of the clip — 2026-12-11

The `start-project` clip and its `screenRecordingJsonLd` are gone. `DemoSection` moved up into its
place, between `Checkouts` and the matrix; its tour already opened with Start.
