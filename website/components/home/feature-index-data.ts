import {
  BellRing,
  Bot,
  Brain,
  CalendarClock,
  ChartColumn,
  CopyPlus,
  FileDiff,
  FolderGit2,
  FolderTree,
  GitBranch,
  GitMerge,
  GitPullRequestArrow,
  Laptop,
  Layers,
  ListChecks,
  Merge,
  MessageSquareText,
  MonitorSmartphone,
  MousePointerClick,
  PanelBottom,
  Play,
  Puzzle,
  ScanSearch,
  Server,
  ServerCog,
  Smartphone,
  Sparkles,
  SquareTerminal,
  Terminal,
  Users,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import {
  OTHER_RESUME_AGENT_NAMES,
  OTHER_STATUS_AGENT_NAMES,
  PHONE_APP_DEVICES,
  PHONE_APP_LABEL,
  PHONE_APP_NAME,
} from "@/lib/app-facts";
import { docsPath } from "@/lib/docs-pages";
import {
  AI_AGENTS_PATH,
  AUTOMATIONS_PATH,
  BEST_TERMINAL_MAC_PATH,
  CLAUDE_ACCOUNTS_PATH,
  CONNECT_AGENTS_PATH,
  FEATURES_PATH,
  GIT_TERMINAL_MAC_PATH,
  LINUX_HOST_PATH,
  MAC_MINI_PATH,
  MOBILE_PATH,
  PARALLEL_PATH,
  PROJECT_SIDEBAR_PATH,
  REVIEW_CHANGES_PATH,
  SKILLS_PATH,
  SSH_TERMINAL_MAC_PATH,
  STACKS_PATH,
  STATUSLINE_PATH,
  TOKEN_USAGE_PATH,
  WORKTREE_AGENTS_PATH,
} from "@/lib/links";
import type { FeatureShotId } from "./feature-shots";

export type IndexItem = {
  icon: LucideIcon;
  title: string;
  shot: FeatureShotId;
  body: string;
  href: string;
  keys?: string;
};

export type IndexGroupId = "run" | "agents" | "monitor" | "ship" | "devices";

export type IndexGroup = {
  id: IndexGroupId;
  icon: LucideIcon;
  title: string;
  blurb: string;
  items: IndexItem[];
  note?: string;
};

export const FEATURE_INDEX: IndexGroup[] = [
  {
    id: "run",
    icon: FolderGit2,
    title: "Run projects",
    blurb: "Point lpm at a folder and press Start.",
    items: [
      {
        icon: ScanSearch,
        title: "Services found for you",
        shot: "services",
        body: "Add or clone a repo and lpm sets up the dev servers it finds, monorepo apps included.",
        href: STACKS_PATH,
      },
      {
        icon: Play,
        title: "One-click start and profiles",
        shot: "profiles",
        body: "Start the whole stack, or just a profile like “backend only”.",
        href: `${FEATURES_PATH}#projects`,
      },
      {
        icon: MousePointerClick,
        title: "Buttons for your commands",
        shot: "actions",
        body: "Tests, migrations and deploys become one-click actions.",
        href: `${FEATURES_PATH}#projects`,
      },
      {
        icon: SquareTerminal,
        title: "Live output, real ports",
        shot: "output",
        body: "A tab per service with the ports it listens on. Port clashes are caught before Start.",
        href: BEST_TERMINAL_MAC_PATH,
      },
      {
        icon: Layers,
        title: "Several projects at once",
        shot: "side-by-side",
        body: "Run projects side by side and jump between them from the keyboard.",
        href: PROJECT_SIDEBAR_PATH,
        keys: "⌃Tab",
      },
    ],
  },
  {
    id: "agents",
    icon: Sparkles,
    title: "AI agents",
    blurb: "Claude Code and Codex, side by side.",
    items: [
      {
        icon: Bot,
        title: "Claude Code, Codex, Gemini, OpenCode",
        shot: "agents",
        body: "One-click launch buttons, with a model and effort picker for Claude Code and Codex.",
        href: AI_AGENTS_PATH,
      },
      {
        icon: BellRing,
        title: "See who’s waiting on you",
        shot: "waiting",
        body: "Working, done or needs you on every tab and in the sidebar, with sounds and banners.",
        href: `${FEATURES_PATH}#agents`,
      },
      {
        icon: MessageSquareText,
        title: "A composer for prompts",
        shot: "composer",
        body: "@ files and logs, paste screenshots, and pick / commands with hints.",
        href: `${FEATURES_PATH}#composer`,
      },
      {
        icon: CopyPlus,
        title: "Run in duplicates",
        shot: "duplicates",
        body: "Run one prompt 2–10 times at once, here and in fresh copies, then keep the best result.",
        href: PARALLEL_PATH,
      },
      {
        icon: GitBranch,
        title: "Copies and Git worktrees",
        shot: "copies",
        body: "Duplicate a project with its .env and node_modules, or create linked worktrees.",
        href: WORKTREE_AGENTS_PATH,
      },
      {
        icon: Brain,
        title: "Memory shared between agents",
        shot: "memory",
        body: "Save a work session in one agent and continue it by name in another.",
        href: `${FEATURES_PATH}#agent-setup`,
      },
      {
        icon: Users,
        title: "Multiple Claude Code accounts",
        shot: "accounts",
        body: "Pin Work, Personal or Client accounts to projects, each signed in once.",
        href: CLAUDE_ACCOUNTS_PATH,
      },
      {
        icon: PanelBottom,
        title: "Status line designer",
        shot: "statusline",
        body: "Choose what Claude Code and Codex show at the bottom: model, branch, context, limits.",
        href: STATUSLINE_PATH,
      },
    ],
    note: `Slash commands, fork and model switching are for Claude Code and Codex only. Resume also covers ${OTHER_RESUME_AGENT_NAMES}, and live status and alerts cover ${OTHER_STATUS_AGENT_NAMES}.`,
  },
  {
    id: "ship",
    icon: GitMerge,
    title: "Review and ship",
    blurb: "Check the diff, open a PR, merge it.",
    items: [
      {
        icon: FileDiff,
        title: "Review every change",
        shot: "review",
        body: "All uncommitted changes, including your agent’s, in one editable diff.",
        href: REVIEW_CHANGES_PATH,
      },
      {
        icon: GitPullRequestArrow,
        title: "AI commits and pull requests",
        shot: "commit",
        body: "Your agent writes the message; one step can branch, commit, push and open a GitHub PR or GitLab MR.",
        href: GIT_TERMINAL_MAC_PATH,
      },
      {
        icon: ListChecks,
        title: "CI alerts and fixes",
        shot: "ci",
        body: "Hear when CI fails on a commit you pushed, then re-run it, or hand it to an agent and keep fixing until green.",
        href: `${docsPath("review-and-git")}#ci`,
      },
      {
        icon: Merge,
        title: "Merge pull requests",
        shot: "merge",
        body: "Merge a pull request or GitLab merge request from the footer, now or when checks pass.",
        href: `${docsPath("review-and-git")}#merge`,
      },
      {
        icon: FolderTree,
        title: "Files tab",
        shot: "files",
        body: "Browse and edit project files with quick open and Git status colors.",
        href: `${FEATURES_PATH}#git`,
        keys: "⌘P",
      },
    ],
  },
  {
    id: "monitor",
    icon: Workflow,
    title: "Automate and monitor",
    blurb: "See what your agents are doing and using.",
    items: [
      {
        icon: CalendarClock,
        title: "Automations",
        shot: "automations",
        body: "Run prompts, commands and actions on a schedule, or when CI fails, a service crashes, an agent finishes, a pull request or email arrives, or an issue lands on you. lpm has to be open on an awake computer.",
        href: AUTOMATIONS_PATH,
      },
      {
        icon: ChartColumn,
        title: "Token stats and plan limits",
        shot: "stats",
        body: "Claude Code and Codex tokens, estimated cost, and 5-hour and weekly meters.",
        href: TOKEN_USAGE_PATH,
      },
      {
        icon: Puzzle,
        title: "Agent setup inspector",
        shot: "skills",
        body: "See the skills, MCP servers and hooks Claude Code and Codex load, and write new skills.",
        href: SKILLS_PATH,
      },
      {
        icon: Terminal,
        title: "lpm CLI and agent skills",
        shot: "cli",
        body: "Start, stop, wait on and duplicate projects from any shell, or let your agents do it.",
        href: CONNECT_AGENTS_PATH,
      },
    ],
  },
  {
    id: "devices",
    icon: MonitorSmartphone,
    title: "Across devices",
    blurb: "Your projects, wherever they run.",
    items: [
      {
        icon: Smartphone,
        title: PHONE_APP_LABEL,
        shot: "phone",
        body: `${PHONE_APP_NAME} mirrors your terminals live on ${PHONE_APP_DEVICES}, shows who needs you, sends push alerts, and lets you answer from Apple Watch.`,
        href: MOBILE_PATH,
      },
      {
        icon: Server,
        title: "SSH projects",
        shot: "ssh",
        body: "Run a project’s terminals, services and actions on any server you can SSH into.",
        href: SSH_TERMINAL_MAC_PATH,
      },
      {
        icon: Laptop,
        title: "Another Mac or PC",
        shot: "computers",
        body: "Run Claude Code and Codex on a paired Mac mini or PC, from your sidebar.",
        href: MAC_MINI_PATH,
      },
      {
        icon: ServerCog,
        title: "Linux servers",
        shot: "linux",
        body: "Type one SSH string and lpm installs itself on the server; run Claude Code and Codex there from your sidebar.",
        href: LINUX_HOST_PATH,
      },
    ],
  },
];

export const FEATURE_INDEX_FACTS = [
  "Builds for macOS, Windows and x86-64 Linux",
  "Any stack that runs in a terminal",
  "No Docker required",
  "Dev servers keep running after you quit",
];
