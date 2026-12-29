import {
  BadgeCheck,
  Puzzle,
  Radio,
  Scale,
  ShieldCheck,
  SquareTerminal,
} from "lucide-react";
import { STATUS_AGENT_NAMES } from "@/lib/app-facts";
import { CONNECT_AGENTS_PATH, lessonPath } from "@/lib/links";
import type { FeatureArea } from "./feature-types";

export const CLI_AREA: FeatureArea = {
  id: "cli",
  title: "Let your scripts and agents drive lpm",
  description:
    "The lpm command and its agent skills give Claude Code, Codex, Gemini CLI, OpenCode, and your scripts the same controls you have in the app.",
  highlights: [
    {
      icon: SquareTerminal,
      title: "The lpm command",
      body: "List projects, start and stop services, read logs, check agent status, and run actions from any terminal. Most commands can print JSON for scripts, and inside a project the name is optional.",
      note: "Changes, live agent status, and automations need the running app. lpm list, logs, project, wait, and config validate also work while it's closed.",
      href: CONNECT_AGENTS_PATH,
      linkLabel: "The CLI for your agents",
    },
    {
      icon: Puzzle,
      title: "Agent skills",
      body: "Install lpm's skills from Settings and Claude Code, Codex, Gemini CLI, and OpenCode learn to control projects, edit configs safely, make copies, and use shared memory.",
    },
    {
      icon: Radio,
      title: "Status with no setup",
      body: "lpm adds its hooks to Claude Code and Codex so live status just works, and Settings can check and repair the Claude Code hooks.",
      note: "Only lpm's own entries are added, and Remove app takes them out.",
      scope: "claude-codex",
    },
  ],
  features: [
    {
      title: "lpm wait",
      body: "Block until a service is up, a port is listening, or a project's agents settle, which is handy before running tests.",
      mono: true,
    },
    {
      title: "lpm duplicate · lpm worktree",
      body: "Make 1 to 50 copies or worktrees in one command, and queue the same action or command, with an optional agent prompt, on each.",
      mono: true,
    },
    {
      title: "lpm run",
      body: "Open a terminal in the app and run an action or any command in it, optionally with a prompt for an agent. It prints the tab it opened.",
      mono: true,
    },
    {
      title: "lpm close",
      body: "Close a terminal tab, now or once its agent is done. A tab that would lose a working agent, a running command, or an unsent message is refused.",
      mono: true,
    },
    {
      title: "lpm logs · lpm status",
      body: `Print a service's recent output, or each ${STATUS_AGENT_NAMES} session's state and how long it has lasted, plus any status posted with lpm set-status.`,
      mono: true,
    },
    {
      title: "lpm config",
      body: "Validate config files, then read and apply changes that the app writes atomically, refusing if someone else changed the file first.",
      mono: true,
    },
    {
      title: "lpm automations",
      body: "List, run, stop, pause (one or all), and reply to automations from a terminal or a script.",
      mono: true,
    },
    {
      title: "lpm set-status",
      body: "Put your own tool's status on a project in the sidebar, with the same sounds and notifications agents get.",
      mono: true,
    },
    {
      title: "lpm awake",
      body: "Keep the computer awake from any terminal or agent: lpm awake 2h, lpm awake 18:00, lpm awake agents, or lpm awake off.",
      mono: true,
      since: "0.7.66",
    },
    {
      title: "lpm pair · lpm mobile pair",
      body: "Pair a headless server with your computer or a phone from its terminal. The phone's QR code draws right in the shell.",
      mono: true,
    },
    {
      title: "One-click install",
      body: "Settings puts lpm on your PATH; on macOS it's linked to the app, so the command updates whenever the app does.",
      note: "The Linux .deb and .rpm add the command when they install.",
    },
  ],
};

export const PLATFORM_AREA: FeatureArea = {
  id: "platform",
  title: "Free, open source, and no tracking",
  description:
    "lpm has no account and no paid tier, and the apps don't track you. Updating, backing up, and removing lpm are all built in.",
  highlights: [
    {
      icon: Scale,
      title: "Free and open source",
      body: "MIT-licensed, with the source and every release on GitHub. No account, no sign-up, no paid tier.",
    },
    {
      icon: ShieldCheck,
      title: "No tracking in the apps",
      body: "The CLI and lpm Link include no analytics. The desktop app sends crash reports and a daily usage ping with no ID on it, and both can be turned off in Settings. It also checks GitHub for updates, and your projects' Git hosts for new commits, pull requests and checks; otherwise the apps go online only for features you turn on and things you start.",
      note: "Pushes to a paired phone pass through lpm's relay, encrypted.",
    },
    {
      icon: BadgeCheck,
      title: "Signed and notarized",
      body: "Each macOS release is Developer ID signed and notarized by Apple, in one build for Apple Silicon and one for Intel.",
      note: "The Windows and Linux builds aren't code-signed yet; compare their SHA-256 checksums before installing.",
    },
  ],
  features: [
    {
      title: "Built-in updates",
      body: "lpm checks for a new version at launch and daily. On macOS and Windows, click Update and it relaunches in place while your services keep running.",
      note: "On Linux, the update notice opens the new download in your browser for you to install.",
    },
    {
      title: "WSL projects on Windows",
      body: "Add a folder inside a WSL distro and its services, terminals, agents and Git run there, on the Linux path, with lpm itself on Windows. Pick the distro from + → WSL folder.",
      note: "Git for Windows is still required.",
    },
    {
      title: "The shell your terminals open in",
      body: "Choose the shell for plain terminals on this computer, such as zsh, bash, fish or nu, or PowerShell, Command Prompt, Git Bash or a WSL distro on Windows. A project can set its own with terminal: { shell }.",
      note: "Services, actions and agents keep the login shell.",
    },
    {
      title: "Clean uninstall",
      body: "Remove app stops your projects and removes the CLI, skills, and agent hooks it added. On macOS it also moves lpm to the Trash; on Windows and Linux you finish in Settings → Apps or with your package manager. Your project folders are left alone.",
    },
    {
      title: "Backup and transfer",
      body: "Export your projects, templates and settings and import them on another computer with the same operating system, and back up the key that encrypts your notes.",
    },
    {
      title: "Searchable settings",
      body: "Find any setting by name, choose Light, Dark, or System, and set a default folder for new projects.",
    },
    {
      title: "Rebindable shortcuts",
      body: "Rebind the shortcuts for switching tabs and panes, renaming a project, and removing one. Press ⌘/ (Ctrl+/ on Windows and Linux) to see every shortcut. lpm refuses combinations that are already taken.",
      keys: ["⌘⌥←", "⌘⌥→"],
    },
    {
      title: "Zoom any viewer",
      body: "Make text bigger in the file viewer, diffs, review screens, Memory, and Automations. Each one remembers its own zoom.",
      keys: ["⌘+", "⌘−", "⌘0"],
    },
    {
      title: "Close without quitting",
      body: "Closing the window hides lpm so terminals and agent status keep going. On macOS, the Dock menu lists every project and whether it's running.",
      note: "On Windows and Linux, open lpm again to bring the window back; Ctrl+Shift+Q quits.",
    },
    {
      title: "Crash recovery",
      body: "If the interface ever crashes, a recovery screen brings it back while your services and terminals keep running, and can copy diagnostics to your clipboard. The crash is reported only while crash reports are on in Settings, or when you press Send report.",
    },
    {
      title: "Support and feedback",
      body: "Describe what's wrong, and your own Claude Code, Codex, Gemini or OpenCode finds the cause and fixes it in its own copy of lpm, then opens a pull request or an issue. Nothing is posted until you say yes.",
      href: lessonPath("found-a-bug-in-lpm-let-your-agent-fix-it"),
      linkLabel: "Watch the support lesson",
    },
  ],
};
