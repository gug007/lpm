import {
  HERDR_FACTS,
  INTELLIGENT_TERMINAL_FACTS,
  ORCA_FACTS,
  PANE_FACTS,
  T3_CODE_FACTS,
  WARP_FACTS,
  WEZTERM_FACTS,
  WINDOWS_TERMINAL_FACTS,
} from "@/lib/rival-facts";

export type TerminalRow = {
  name: string;
  href: string;
  runsOn: string;
  installer: string;
  needsYou: string;
  keptApart: string;
  devServers: string;
  shells: string;
};

export type TerminalPick = TerminalRow & {
  bestFor: string;
  why: string;
  goodToKnow: string;
  price: string;
  license: string;
};

// The day everything on this page was read, which can be later than the
// `checked` date of a fact it shares with other pages.
export const TERMINALS_CHECKED = "2026-12-30";

export const TERMINALS: TerminalPick[] = [
  {
    name: "lpm",
    href: "/",
    bestFor: "Several agents beside the dev servers they need",
    why: "Claude Code, Codex and four other agents show their status under their project, with a sound and a Windows notification when one needs you. lpm finds the project's dev servers when you add the folder and runs them in the same window.",
    goodToKnow:
      "Ours. The Windows app is a beta that isn't code-signed yet, and it needs Git for Windows. The chat view, Resume session and New worktree aren't ready for WSL projects yet. Cursor CLI can't tell lpm that it's waiting for you.",
    runsOn: "Windows 11, x64, in beta",
    installer: "not signed yet",
    needsYou: "status per agent, sound, Windows notification",
    keptApart: "a worktree or a full copy, if you choose one",
    devServers: "finds them in the folder and starts them",
    shells: "Git Bash; PowerShell or Command Prompt tabs; WSL, with limits",
    price: "$0",
    license: "MIT",
  },
  {
    name: "Windows Terminal",
    href: "https://github.com/microsoft/terminal",
    bestFor: "One or two sessions, with nothing to install",
    why: "It comes with Windows 11 and opens PowerShell, Command Prompt, Git Bash and WSL in tabs and panes. From version 1.25, Shift+Enter adds a new line in Claude Code.",
    goodToKnow:
      "It treats an agent like any other program, so a tab can show a bell but not a status. Claude Code needs a setting before it rings.",
    runsOn: WINDOWS_TERMINAL_FACTS.platforms,
    installer: "comes with Windows 11",
    needsYou: "a bell on the tab; Claude Code needs a setting first",
    keptApart: "the same folder, unless you make a worktree",
    devServers: "you start them in a tab",
    shells: "PowerShell, Command Prompt, Git Bash, WSL",
    price: WINDOWS_TERMINAL_FACTS.price,
    license: WINDOWS_TERMINAL_FACTS.license,
  },
  {
    name: "Intelligent Terminal",
    href: "https://github.com/microsoft/intelligent-terminal",
    bestFor: "Windows Terminal, plus a view of your agents",
    why: "Microsoft's own fork of Windows Terminal. A sidebar shows what Claude Code and Codex are doing in each tab, and puts a dot on a tab that is waiting for you. It installs next to Windows Terminal, so you can try it without switching.",
    goodToKnow:
      "Microsoft calls it experimental. Its docs don't describe a separate folder for each agent, so two agents opened in one folder share its files.",
    runsOn: INTELLIGENT_TERMINAL_FACTS.platforms,
    installer: "Microsoft Store or winget",
    needsYou: "status per tab, a dot on the one waiting",
    keptApart: "the same folder, unless you make a worktree",
    devServers: "you start them in a tab",
    shells: "PowerShell, Command Prompt, Git Bash, WSL",
    price: INTELLIGENT_TERMINAL_FACTS.price,
    license: INTELLIGENT_TERMINAL_FACTS.license,
  },
  {
    name: "Warp",
    href: "https://www.warp.dev/",
    bestFor: "An everyday terminal that also tracks agents",
    why: "After a one-time setup for Claude Code and Codex, each tab shows whether its agent is working, blocked or done, and alerts arrive as Windows notifications.",
    goodToKnow:
      "The Claude Code setup needs jq, a small tool you install yourself, and Command Prompt isn't supported. The terminal is free without an account, and plans with AI usage cost extra.",
    runsOn: "Windows 10 and 11, x64 and ARM64",
    installer: "signed",
    needsYou: "status per tab and Windows notification, after a setup",
    keptApart: "a worktree, once you set one up",
    devServers: "commands you save in a Tab Config",
    shells: "PowerShell, Git Bash, WSL 2",
    price: WARP_FACTS.price,
    license: WARP_FACTS.license,
  },
  {
    name: "WezTerm",
    href: "https://wezterm.org/",
    bestFor: "One config file on Windows, Mac and Linux",
    why: "Everything is set in one Lua file, so you can change what happens when an agent rings the bell. Codex alerts arrive as Windows notifications, and Shift+Enter works in Claude Code without any setup.",
    goodToKnow: `Its latest stable release is ${WEZTERM_FACTS.latestRelease}, and its changelog says the nightly build is usually the best one to use.`,
    runsOn: WEZTERM_FACTS.platforms,
    installer: "stable release isn't signed",
    needsYou: "notification from Codex, a beep from Claude Code after a setting",
    keptApart: "the same folder, unless you make a worktree",
    devServers: "commands in your Lua file",
    shells: "any shell you set, and it finds WSL",
    price: WEZTERM_FACTS.price,
    license: WEZTERM_FACTS.license,
  },
  {
    name: "Pane",
    href: "https://runpane.com/",
    bestFor: "Repos on both sides, Windows and WSL",
    why: "Add a repo by its WSL path, and its terminals and agents run in that distro. Every task gets its own worktree, branch and ports. When you quit, Pane asks whether to keep your agents and dev servers running.",
    goodToKnow:
      "The installer isn't code-signed yet, and it needs Git for Windows. In terminal tabs, the only kind for WSL repos, it starts Claude Code and Codex with permission prompts turned off.",
    runsOn: "Windows, x64 and ARM64",
    installer: "not signed yet",
    needsYou: "status dots, an Approvals list, Windows notification",
    keptApart: "a worktree per task, automatic",
    devServers: "a run script you write, or Claude drafts",
    shells: "Git Bash first, PowerShell, Command Prompt, WSL repos",
    price: PANE_FACTS.price,
    license: PANE_FACTS.license,
  },
  {
    name: "Orca",
    href: "https://orca.dev/",
    bestFor: "A worktree for every task, on Windows or in WSL",
    why: "The sidebar marks each agent as working, done or waiting for you, and agents keep running after you quit. For a WSL 2 project, Orca runs a small server inside the distro, so Git, files and terminals stay in Linux.",
    goodToKnow:
      "It starts agents with their permission prompts turned off unless you change that in Settings.",
    runsOn: "Windows 10 and 11 on x64, Windows 11 on ARM64",
    installer: "signed",
    needsYou: "status in the sidebar, sound, Windows notification",
    keptApart: "a worktree per task, automatic",
    devServers: "commands you list in orca.yaml",
    shells: "PowerShell, Command Prompt, Git Bash, WSL repos",
    price: ORCA_FACTS.price,
    license: ORCA_FACTS.license,
  },
  {
    name: "Herdr",
    href: "https://herdr.dev/",
    bestFor: "Agents on this PC and on servers, in one sidebar",
    why: "Terminals run in the background, so agents and dev servers carry on after you close or update the app. Machines you add over SSH join the same list.",
    goodToKnow:
      "Alerts show inside the app until you choose System in its settings. Its settings run your terminals in Windows or in one WSL distro. To see both side by side, you add the distro with a command.",
    runsOn: "Windows 10 and 11, x64",
    installer: "signed app, installed from PowerShell",
    needsYou: "status in the sidebar, sound, Windows notification if you turn it on",
    keptApart: "a worktree, when you ask for one",
    devServers: "you start them in a terminal",
    shells: "PowerShell, Command Prompt, Git Bash, WSL",
    price: HERDR_FACTS.price,
    license: HERDR_FACTS.license,
  },
  {
    name: "T3 Code",
    href: "https://t3.codes/",
    bestFor: "Chat threads instead of terminals",
    why: "Every agent is a chat thread, and the same threads open on your PC, in a browser and on your phone. Each one is labeled when it waits for your answer or approval.",
    goodToKnow:
      "New threads start with permission prompts turned off, and desktop alerts are off too, until you change each in Settings. Closing the last window stops your agents unless you set T3 Code to keep running.",
    runsOn: "Windows 10 and 11, x64 and ARM64",
    installer: "signed",
    needsYou: "label on each thread, Windows notification if you turn it on",
    keptApart: "a worktree per thread, if you choose it",
    devServers: "actions you save in t3.json",
    shells: "PowerShell first, Git Bash by an environment variable, WSL",
    price: T3_CODE_FACTS.price,
    license: T3_CODE_FACTS.license,
  },
];
