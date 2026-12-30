# /best-apps-to-run-multiple-coding-agents: content and copy plan

Page route: `/best-apps-to-run-multiple-coding-agents`
Target primary keyword: **best app to run multiple claude code agents** (plus `best apps to run
multiple coding agents`, `run multiple codex agents`, `which app shows which agent is stuck`)
Intent: a developer already running two or more Claude Code or Codex sessions who has lost
track of them, and is searching or asking an AI assistant which app to use.

**Angle:** a fair list that helps people choose by situation. lpm is first and says it is ours.
The page starts with what Claude Code and Codex already do on their own, because some readers
need no app.

**What it leaves to other pages:**

- `/conductor-alternatives`: people leaving Conductor
- `/run-claude-code-in-parallel`: how to do it in lpm
- `/best-terminal-for-claude-code-and-codex`: terminals

## 1. Metadata

```ts
title: "Best Apps to Run Multiple Coding Agents (2027)"   // 46 chars, 52 with " — lpm"
description: "Ten apps for running several Claude Code or Codex agents, compared: which show who needs you, which run on Windows or Linux, and which have a phone app."   // 152 chars
```

Structured data: `webPageJsonLd` (`dateModified`: `APPS_CHECKED`) and `breadcrumbJsonLd`
(Home → Compare → Best apps to run multiple coding agents). `FAQPage` comes from
`components/vs/faq.tsx`. There is no `ItemList`: `itemListJsonLd` takes pages on this site,
and nine of the ten apps are elsewhere.

## 2. Section order

`ComparisonHero → WhichApp → BuiltIns → AtAGlance (#at-a-glance) → Picks → ComparisonBasis →
Faq → RelatedPages → Cta`

The table and the list are `components/vs/glance-table.tsx` and `components/vs/app-picks.tsx`,
shared with `/conductor-alternatives`.

## 3. Facts

The ten apps: lpm, Orca, T3 Code, Conductor, cmux, Herdr, Pane, Paseo, Warp, Claude Squad. Facts
other pages share (platforms, price, license, phone app) live in `lib/rival-facts.ts`; the rest
is in `_components/`, and every page it was read on is in `app-sources.ts`. All of it was read on
2026-12-26 (`APPS_CHECKED`). Where a source says nothing, the cell says "not documented" or "none
listed", never a bare no.

Easy to get wrong:

| Point | What the source says |
| --- | --- |
| cmux | Three things: the Mac app, cmux NEXT (a rewrite its docs call a preview, which the homepage now describes) and cmux TUI, a separate terminal program for macOS and Linux (cmux.com/tui also lists Windows, but no Windows build is published) |
| Herdr | The row is the desktop app. Herdr TUI is the original and the two don't share agents |
| Conductor | Never say it is shutting down or that its cloud is gone (see `/vs/conductor`'s `_copy.md`) |
| Orca | Its docs: "By default, Orca launches supported CLIs with their permission-bypass flag" |
| Claude Code and Codex | Neither maker's app is documented as running the other's agent, but OpenAI has a Codex plugin for Claude Code, so never write that Claude Code can't use Codex. Codex CLI does have an agent list, `codex agents` |
| Pane | The Android app is a file from Pane's site, not on Google Play. Its pages disagree on whether agents survive quitting, so the page doesn't say |

lpm's own row was checked in the app's code: a new agent tab shares the project folder until you
make a copy or worktree, Gemini CLI never reports Problem, Cursor CLI never reports Needs you, and
the chat view covers Claude Code, Codex and OpenCode 2.
