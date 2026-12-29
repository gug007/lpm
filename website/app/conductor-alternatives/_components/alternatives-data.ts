import {
  CLAUDE_SQUAD_FACTS,
  CMUX_FACTS,
  CONDUCTOR_FACTS,
  EMDASH_CLASSIC_FACTS,
  NIMBALYST_FACTS,
  ORCA_FACTS,
  PANE_FACTS,
  PARADEV_FACTS,
  PASEO_FACTS,
  T3_CODE_FACTS,
} from "@/lib/rival-facts";

export type GlanceRow = {
  name: string;
  href: string;
  runsOn: string;
  price: string;
  source: string;
  phone: string;
  devServers: string;
};

export type Alternative = GlanceRow & {
  bestFor: string;
  why: string;
  goodToKnow: string;
};

// The table is only as fresh as the tool read longest ago.
export const ALTERNATIVES_CHECKED = [
  CLAUDE_SQUAD_FACTS,
  CMUX_FACTS,
  CONDUCTOR_FACTS,
  EMDASH_CLASSIC_FACTS,
  NIMBALYST_FACTS,
  ORCA_FACTS,
  PANE_FACTS,
  PARADEV_FACTS,
  PASEO_FACTS,
  T3_CODE_FACTS,
]
  .map((facts) => facts.checked)
  .sort()[0];

const CONDUCTOR_PAGES_CITED = ["installation", "cloud/faq", "changelog", "announcement"];

export const ALTERNATIVE_SOURCES = [
  ...CONDUCTOR_FACTS.sources.filter((source) =>
    CONDUCTOR_PAGES_CITED.some((page) => source.href.endsWith(page)),
  ),
  ...PANE_FACTS.sources,
  ...T3_CODE_FACTS.sources,
  ...PASEO_FACTS.sources,
  ...ORCA_FACTS.sources,
  ...PARADEV_FACTS.sources,
  ...EMDASH_CLASSIC_FACTS.sources,
  ...NIMBALYST_FACTS.sources,
  ...CMUX_FACTS.sources,
  ...CLAUDE_SQUAD_FACTS.sources,
];

// The row every other one is read against.
export const CONDUCTOR_ROW: GlanceRow = {
  name: "Conductor",
  href: "https://www.conductor.build/",
  runsOn: CONDUCTOR_FACTS.platforms,
  price: CONDUCTOR_FACTS.price,
  source: "no public source",
  phone: "iPhone",
  devServers: CONDUCTOR_FACTS.devServers,
};

export const ALTERNATIVES: Alternative[] = [
  {
    name: "lpm",
    href: "/",
    bestFor: "Agents next to the dev servers they need",
    why: "Finds a project's dev servers when you add the folder, gives each agent a worktree or a full copy with your .env files, and shows in the sidebar which agent is working, done or waiting for you.",
    goodToKnow:
      "Ours. Windows and Linux are in beta, and it has no cloud machines of its own.",
    runsOn: "macOS; Windows 11 and x64 Linux in beta",
    price: "$0",
    source: "MIT",
    phone: "free, iPhone, iPad and Android",
    devServers: "finds them when you add the folder",
  },
  {
    name: "Pane",
    href: "https://runpane.com/",
    bestFor: "Windows on ARM, WSL, and one agent that runs the others",
    why: "Every Pane gets its own worktree, branch and block of ten ports, and a Session is a chat with a lead agent that starts the other agents and brings you their questions.",
    goodToKnow:
      "Reads conductor.json for project scripts, and can bring Conductor sessions in with their agents resumed.",
    runsOn: PANE_FACTS.platforms,
    price: PANE_FACTS.price,
    source: PANE_FACTS.license,
    phone: PANE_FACTS.phoneApp,
    devServers: PANE_FACTS.devServers,
  },
  {
    name: "T3 Code",
    href: "https://t3.codes/",
    bestFor: "A fast chat view for every agent, on desktop, web and phone",
    why: "Runs Claude Code, Codex, OpenCode, Grok Build and other agents as chat threads, each in its own worktree if you like, then commits, pushes and opens the pull request with one button.",
    goodToKnow:
      "A Setup action in t3.json can run each time a worktree is created, which is where a Conductor setup script goes.",
    runsOn: T3_CODE_FACTS.platforms,
    price: T3_CODE_FACTS.price,
    source: T3_CODE_FACTS.license,
    phone: T3_CODE_FACTS.phoneApp,
    devServers: T3_CODE_FACTS.devServers,
  },
  {
    name: "Paseo",
    href: "https://paseo.sh/",
    bestFor: "Agents on several computers, from any device",
    why: "A background service runs the agents on each computer you add, and the desktop, web, phone and command-line apps all connect to it. Each workspace can have its own worktree, and agents can start other agents.",
    goodToKnow:
      "Reads the same .worktreeinclude file as Conductor, and can give each service in paseo.json its own port in every worktree.",
    runsOn: PASEO_FACTS.platforms,
    price: PASEO_FACTS.price,
    source: PASEO_FACTS.license,
    phone: PASEO_FACTS.phoneApp,
    devServers: PASEO_FACTS.devServers,
  },
  {
    name: "Orca",
    href: "https://orca.dev/",
    bestFor: "Giving agents jobs from Slack, Linear or GitHub",
    why: "Runs Claude Code, Codex, Gemini and Cursor CLI in parallel, each in its own worktree, with bots that pick up jobs from Slack, Linear or GitHub and ask you when they need you.",
    goodToKnow: "Its phone app, in beta, is free on iPhone, iPad and Android.",
    runsOn: ORCA_FACTS.platforms,
    price: ORCA_FACTS.price,
    source: ORCA_FACTS.license,
    phone: ORCA_FACTS.phoneApp,
    devServers: ORCA_FACTS.devServers,
  },
  {
    name: "Paradev",
    href: "https://paradev.com/",
    bestFor: "Cloud workspaces for a team",
    why: "Formerly Superset. Gives every task its own worktree, branch and terminal, and runs Claude Code, Codex and many other agents on your computer or in its cloud.",
    goodToKnow: `No Windows build. The phone app needs Pro, and cloud workspaces are ${PARADEV_FACTS.cloud}.`,
    runsOn: PARADEV_FACTS.platforms,
    price: PARADEV_FACTS.price,
    source: PARADEV_FACTS.license,
    phone: PARADEV_FACTS.phoneApp,
    devServers: PARADEV_FACTS.devServers,
  },
  {
    name: "Emdash Classic",
    href: "https://emdash.com/classic",
    bestFor: "Trying many different agents",
    why: "Works with more than 25 coding agents, and keeps each task's branch, worktree, terminal, conversations and review state together.",
    goodToKnow:
      "It gets fixes only now. New work goes into Emdash 2.0, a cloud version for teams with a waitlist.",
    runsOn: EMDASH_CLASSIC_FACTS.platforms,
    price: EMDASH_CLASSIC_FACTS.price,
    source: EMDASH_CLASSIC_FACTS.license,
    phone: "none listed",
    devServers: EMDASH_CLASSIC_FACTS.devServers,
  },
  {
    name: "Nimbalyst",
    href: "https://nimbalyst.com/",
    bestFor: "Editing files and steering agents in one window",
    why: "Starts Claude Code, Codex and other agents side by side, can give each one a worktree, and lets you edit the files they touch in real editors.",
    goodToKnow: "Its phone app is free on iPhone and iPad.",
    runsOn: NIMBALYST_FACTS.platforms,
    price: NIMBALYST_FACTS.price,
    source: NIMBALYST_FACTS.license,
    phone: NIMBALYST_FACTS.phoneApp,
    devServers: "not documented",
  },
  {
    name: "cmux",
    href: "https://cmux.com/",
    bestFor: "A terminal multiplexer for agents on a Mac",
    why: "Ghostty terminals, agent chats and Chromium browsers in one Mac app. Any agent that runs in a terminal works there, and Claude Code, Codex and other Agent Client Protocol agents can run as chat tabs.",
    goodToKnow: `The app is Mac only; cmux TUI, a separate terminal version, also runs on Linux and Windows. Its iPhone app is in beta and comes with the ${CMUX_FACTS.phonePlan} Pro plan.`,
    runsOn: CMUX_FACTS.platforms,
    price: CMUX_FACTS.price,
    source: CMUX_FACTS.license,
    phone: `iPhone, in beta, with the ${CMUX_FACTS.phonePlan} plan`,
    devServers: CMUX_FACTS.devServers,
  },
  {
    name: "Claude Squad",
    href: "https://github.com/smtg-ai/claude-squad",
    bestFor: "Staying in the terminal",
    why: "A terminal app that runs Claude Code, Codex, Gemini or Aider in separate tmux sessions, each on its own worktree and branch, and lets you review the changes before you push.",
    goodToKnow: `Needs tmux and the GitHub CLI. Its latest release is ${CLAUDE_SQUAD_FACTS.latestRelease}.`,
    runsOn: CLAUDE_SQUAD_FACTS.platforms,
    price: CLAUDE_SQUAD_FACTS.price,
    source: CLAUDE_SQUAD_FACTS.license,
    phone: "none listed",
    devServers: "not documented",
  },
];
