import {
  CLAUDE_SQUAD_FACTS,
  CMUX_FACTS,
  CONDUCTOR_FACTS,
  HERDR_FACTS,
  ORCA_FACTS,
  PANE_FACTS,
  PASEO_FACTS,
  T3_CODE_FACTS,
  WARP_FACTS,
} from "@/lib/rival-facts";

export type AppRow = {
  name: string;
  href: string;
  runsOn: string;
  agents: string;
  keptApart: string;
  needsYou: string;
  phone: string;
  price: string;
};

export type AppPick = AppRow & {
  bestFor: string;
  why: string;
  goodToKnow: string;
  license: string;
};

// The day everything on this page was read, which can be later than the
// `checked` date of a fact it shares with other pages.
export const APPS_CHECKED = "2026-12-26";

export const APPS: AppPick[] = [
  {
    name: "lpm",
    href: "/",
    bestFor: "Agents next to the dev servers they need",
    why: "Claude Code, Codex and four other agents show their status under their project in the sidebar, and lpm finds and starts the project's dev servers in the same window. You can also send one prompt to several copies of the project and keep the best result.",
    goodToKnow:
      "Ours. Agents share your project folder until you make a copy or a worktree, Windows and Linux are in beta, and it has no cloud machines of its own.",
    runsOn: "macOS; Windows 11 and x64 Linux in beta",
    agents: "any terminal agent; status for Claude Code, Codex and four more",
    keptApart: "a worktree or a full copy, if you choose one",
    needsYou: "status in the sidebar, sound, notification, phone alert",
    phone: "free, iPhone, iPad and Android",
    price: "$0",
    license: "MIT",
  },
  {
    name: "Orca",
    href: "https://orca.dev/",
    bestFor: "Giving agents jobs from Slack, Linear or GitHub",
    why: "Every task gets its own worktree, and the sidebar marks each one as working, done or waiting for you. Its bots take jobs from Slack, Linear or GitHub and ask you when they need an answer.",
    goodToKnow:
      "It starts agents with their permission prompts turned off unless you change that in Settings.",
    runsOn: ORCA_FACTS.platforms,
    agents: "Claude Code, Codex and any terminal agent",
    keptApart: "a worktree per task, automatic",
    needsYou: "status in the sidebar, sound, notification, phone alert",
    phone: ORCA_FACTS.phoneApp,
    price: ORCA_FACTS.price,
    license: ORCA_FACTS.license,
  },
  {
    name: "T3 Code",
    href: "https://t3.codes/",
    bestFor: "One chat inbox on desktop, web and phone",
    why: "Every agent is a chat thread, and the same threads show on your desktop, in a browser and on your phone. You can approve a step or answer a question from any of them.",
    goodToKnow:
      "Phone alerts need a T3 Connect sign-in, which is free for up to three computers.",
    runsOn: T3_CODE_FACTS.platforms,
    agents: "Claude Code, Codex, OpenCode and others",
    keptApart: "a worktree per thread, if you choose it",
    needsYou: "status on each thread, phone alert, optional desktop alerts",
    phone: T3_CODE_FACTS.phoneApp,
    price: T3_CODE_FACTS.price,
    license: T3_CODE_FACTS.license,
  },
  {
    name: "Conductor",
    href: "https://www.conductor.build/",
    bestFor: "Taking a task from prompt to merged pull request",
    why: "Each task gets its own workspace, branch and diff, and the app helps you review it, open the pull request and merge. A long-running chat, called a Conductor, can run the other agents and come back when it needs a decision.",
    goodToKnow:
      "Mac only. To reach your Mac's workspaces from the iPhone app, the Mac has to be awake with Conductor open.",
    runsOn: CONDUCTOR_FACTS.platforms,
    agents: CONDUCTOR_FACTS.agents,
    keptApart: "a worktree per workspace, automatic",
    needsYou: "sidebar mark when one needs input, sound, notification",
    phone: "free, iPhone",
    price: CONDUCTOR_FACTS.price,
    license: "no public source",
  },
  {
    name: "cmux",
    href: "https://cmux.com/",
    bestFor: "A Mac terminal that lights up waiting agents",
    why: "Your agents stay in real Ghostty terminals. When one needs you, its pane gets a ring and the sidebar shows a badge, so you can go straight to it.",
    goodToKnow:
      "Two agents in the same folder edit the same files unless you make or script a worktree yourself. The Linux version, cmux TUI, is a separate program that runs inside your terminal.",
    runsOn: CMUX_FACTS.platforms,
    agents: "any terminal agent",
    keptApart: "the same folder, unless you make or script a worktree",
    needsYou: "ring on the pane, sidebar badge, notification, phone alert",
    phone: `iPhone and iPad, in beta, with the ${CMUX_FACTS.phonePlan} plan`,
    price: CMUX_FACTS.price,
    license: CMUX_FACTS.license,
  },
  {
    name: "Herdr",
    href: "https://herdr.dev/",
    bestFor: "Agents on several machines, in one sidebar",
    why: "Agents keep running in the background when you close the window. Add a server over SSH and its agents join the same list, marked working, done or waiting for you.",
    goodToKnow:
      "Herdr TUI, the original terminal version, is a separate program. Agents you start in one don't show up in the other.",
    runsOn: HERDR_FACTS.platforms,
    agents: "any terminal agent",
    keptApart: "a worktree, when you ask for one",
    needsYou: "status in the sidebar, sound, notification",
    phone: HERDR_FACTS.phoneApp,
    price: HERDR_FACTS.price,
    license: HERDR_FACTS.license,
  },
  {
    name: "Pane",
    href: "https://runpane.com/",
    bestFor: "Windows and WSL, with every approval in one list",
    why: "Every task gets its own worktree, branch and ports without any setup. When agents need your approval, an Approvals row in the sidebar opens everything that is waiting for you.",
    goodToKnow:
      "The Android app isn't on Google Play yet, so you install it from a file on Pane's site.",
    runsOn: PANE_FACTS.platforms,
    agents: "Claude Code, Codex and any terminal agent",
    keptApart: "a worktree per task, automatic",
    needsYou: "status dots, an Approvals list, notification, phone alert",
    phone: PANE_FACTS.phoneApp,
    price: PANE_FACTS.price,
    license: PANE_FACTS.license,
  },
  {
    name: "Paseo",
    href: "https://paseo.sh/",
    bestFor: "Agents on several computers, from any device",
    why: "A background service runs the agents on each computer you add, and you can open them from any device. The sidebar shows the status of each workspace.",
    goodToKnow:
      "A new workspace can use your project folder, where agents share the same files. Choose New worktree to keep them apart.",
    runsOn: PASEO_FACTS.platforms,
    agents: "Claude Code, Codex, OpenCode and many others",
    keptApart: "a worktree per workspace, if you choose it",
    needsYou: "status in the sidebar, notification, phone alert",
    phone: PASEO_FACTS.phoneApp,
    price: PASEO_FACTS.price,
    license: PASEO_FACTS.license,
  },
  {
    name: "Warp",
    href: "https://www.warp.dev/",
    bestFor: "An everyday terminal that also tracks agents",
    why: "You keep one terminal for everything, and each tab shows whether its agent is working, blocked or done.",
    goodToKnow:
      "Alerts work for Warp's own agent, and for Claude Code, Codex and OpenCode after a one-time setup.",
    runsOn: WARP_FACTS.platforms,
    agents: "Claude Code, Codex, other terminal agents and its own",
    keptApart: "a worktree, once you set one up",
    needsYou: "tab badges, notification for some agents",
    phone: "none listed; a shared session opens in the phone's browser",
    price: WARP_FACTS.price,
    license: WARP_FACTS.license,
  },
  {
    name: "Claude Squad",
    href: "https://github.com/smtg-ai/claude-squad",
    bestFor: "Staying in the terminal with tmux",
    why: "One terminal screen lists your sessions, each on its own branch, with a preview and a diff to check before you push.",
    goodToKnow: `Needs tmux and the GitHub CLI. Its latest release is ${CLAUDE_SQUAD_FACTS.latestRelease}.`,
    runsOn: CLAUDE_SQUAD_FACTS.platforms,
    agents: "Claude Code, Codex, Gemini, Aider and others",
    keptApart: "a worktree per session, automatic",
    needsYou: "alerts not documented",
    phone: "none listed",
    price: CLAUDE_SQUAD_FACTS.price,
    license: CLAUDE_SQUAD_FACTS.license,
  },
];
