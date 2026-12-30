# /conductor-alternatives — Content & Copy Plan

Page route: `/conductor-alternatives`
Target primary keyword: **conductor alternatives** (plus `conductor.build alternative`,
`conductor alternative windows`, `open source conductor alternative`)
Intent: someone comparing apps that run Claude Code, Codex and other agents in parallel the
way Conductor (conductor.build) does, after the list articles that rank for these searches.
`/vs/conductor` stays the one-to-one page; this one is the list, and each links to the other.

**Angle:** a fair list. lpm is first and says it is ours; the other nine are described from
their own sites and repositories, each with what it is best for and one thing to know. Where a
site says nothing, the cell says "not documented" or "none listed", never a bare no.

**Why searchers look**, kept to what Conductor's own pages say: Mac only, no public source,
cloud workspaces on paid plans with no prices listed, and the Meta announcement. The page
must never say Conductor is shutting down or that its cloud is gone (see `/vs/conductor`'s
`_copy.md`). The announcement page still says Conductor Cloud would shut down within weeks,
and now adds that plans have changed and Conductor is still being developed.

## 1. Metadata

```ts
title: "10 Conductor Alternatives for Coding Agents (2027)"   // 50 chars, 56 with " — lpm"
description: "Conductor runs only on a Mac. Pane, T3 Code, Paseo, Orca, Paradev, lpm and four more compared on platforms, price, license, phone apps and dev servers."   // 151 chars
```

Structured data: `webPageJsonLd` (`dateModified`: the oldest `checked` of the facts used),
`breadcrumbJsonLd` (Home → Compare → Conductor alternatives). `FAQPage` comes from
`components/vs/faq.tsx`.

## 2. Section order

`ComparisonHero → ComparisonBasis → WhySwitch → Picks → AtAGlance (#at-a-glance) →
FromConductor → Faq → RelatedPages → Cta`

## 3. Facts

Every fact about another tool lives in `lib/rival-facts.ts` with the day it was read. Pane,
T3 Code, Paseo and Claude Squad were added on 2026-12-18; Paradev, Emdash Classic and
Nimbalyst were read again on 2026-12-29, and the `checked` dates there have the rest.
Descriptions in `alternatives-data.ts` were read on 2026-12-18:

| Tool | Description source |
| --- | --- |
| Pane | runpane.com homepage and pricing; README (Sessions, ten ports from `PANE_PORT`, `.env` copied by default, iPhone and Android apps); `docs/IMPORTING_FROM_ANOTHER_TOOL.md` (reads `conductor.json`, brings Conductor sessions in) |
| T3 Code | README (agents, worktree per thread, one-button PR, macOS/Windows/Linux, iOS/Android, MIT); `docs/user/t3-json.md` (`runOnWorktreeCreate`) |
| Paseo | README (daemon, desktop/web/phone/CLI clients, agents start agents); paseo.sh FAQ (free and open source); LICENSE (Apache-2.0); `/docs/worktrees` (`.worktreeinclude`, services with `$PASEO_PORT`); release v0.21.6 assets (macOS, Windows, Linux) |
| Orca | orca.dev meta description and homepage (agents, worktrees, bots from Slack, Linear, GitHub) |
| Paradev | paradev.com (formerly Superset, worktree per task, local or cloud) |
| Emdash Classic | emdash.com/classic (25+ agents, task keeps branch, worktree, terminal, conversations) |
| Nimbalyst | nimbalyst.com (agents side by side, Git worktrees, real editors) |
| cmux | cmux.com (Ghostty terminals, agent chats, Chromium browsers; ACP agents as chat tabs) |
| Claude Squad | README (tmux plus worktrees, agents, needs tmux and gh, AGPL-3.0); latest release v1.0.20 on 2026-08-20 |

lpm's own claims come from `/vs/conductor`'s claims table: platforms, MIT, lpm Link, dev
servers found on add, worktree or full copy with `.env` files, no hosted machines. (Diff line
comments exist since 0.7.88, so the page doesn't list their absence.) The Moving over rows follow `components/docs/guides/conductor-guide.tsx`.

Solo is left out: its FAQ says it links checkouts you made yourself rather than creating
worktrees, so it doesn't stand in for Conductor.
