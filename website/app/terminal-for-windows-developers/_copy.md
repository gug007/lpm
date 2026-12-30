# /terminal-for-windows-developers: content and copy plan

Target searches: **best terminal for claude code windows**, `best windows terminal for claude code`,
`best terminal for windows for claude code`, plus Codex, WSL and ARM.
The address stays from the page's first version, which was only about lpm.

**Angle:** a fair answer first. Windows Terminal is enough for one or two sessions. lpm is one of
nine and says it is ours.

**What it leaves to other pages:**

- `/vs/cmux`: cmux on Windows
- `/best-apps-to-run-multiple-coding-agents`: agent apps on every system
- `/best-terminal-for-claude-code-and-codex`: what lpm does for agents, on any system

## Facts

Read on 2026-12-30 (`TERMINALS_CHECKED`) in docs, release files and source code. Nothing was run on a
Windows PC. The pages are in `_components/sources.ts`. Shared facts are in `lib/rival-facts.ts`.

Easy to get wrong:

| Point | What the source says |
| --- | --- |
| Windows Terminal's bell | By default a bell plays a sound and marks the tab. Only the taskbar flash is off |
| Its settings file | It always has a `profiles` block, so never show a snippet with a second one: the last one wins and can hide the reader's profiles |
| Claude Code's alert | Off in Windows Terminal. With `terminal_bell` it comes about 6 seconds after a permission prompt, about 60 after Claude finishes |
| Permission prompts | Orca, Pane (terminal tabs) and T3 Code all start agents without them. Never name only one |
| Pane in WSL | Its chat tabs don't run there, only terminal tabs |
| Herdr | The desktop app, not Herdr TUI. The app is signed, but it installs with a PowerShell command |
| Intelligent Terminal | Microsoft's experimental fork, a separate app from Windows Terminal |
| cmux TUI | Its page names Windows, but the release list had no Windows file on 2026-12-30 |

lpm in a WSL project, from the app's code: services, terminals and the agents in them run in the
distro. The chat view and Resume session read only the Windows user's folders, and New worktree uses
the Windows Git. Background actions, automations and AI commit messages run on the Windows side.
