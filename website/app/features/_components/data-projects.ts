import { MousePointerClick, Play, ScanSearch } from "lucide-react";
import {
  DOCS_PATH,
  PORT_IN_USE_PATH,
  PROJECT_SIDEBAR_PATH,
  STACKS_PATH,
  lessonPath,
} from "@/lib/links";
import type { FeatureArea } from "./feature-types";

export const PROJECTS_AREA: FeatureArea = {
  id: "projects",
  title: "Add a project once. Start it all with one click.",
  description:
    "lpm reads each repo, sets up its dev servers, and gives every project a Start button, live output, and one-click commands.",
  highlights: [
    {
      icon: ScanSearch,
      title: "Automatic service detection",
      body: "Add a folder or clone a repo and lpm reads its files to set up start commands, working folders, and ports. It knows Node, Python, Ruby, PHP, Phoenix, Spring Boot, .NET, Go, Rust, Flutter, Hugo, Docker Compose, Procfiles, and Make or just tasks, monorepo workspaces included.",
      note: "Rule-based and offline. Runs when you add or clone a local project.",
      href: STACKS_PATH,
      linkLabel: "Every stack lpm detects",
    },
    {
      icon: Play,
      title: "One-click start and stop",
      body: "One button starts or stops every dev server in a project, or just a saved profile like “backend only”. lpm checks for busy ports first, and the sidebar dot turns green while it runs.",
      href: PROJECT_SIDEBAR_PATH,
      linkLabel: "The project sidebar",
    },
    {
      icon: MousePointerClick,
      title: "Action buttons",
      body: "Turn tests, builds, deploys, migrations, and log tails into one-click buttons in the project header or terminal footer. A three-step wizard covers what it does, how it looks, and how it runs.",
      href: DOCS_PATH,
      linkLabel: "Configuration docs",
    },
  ],
  features: [
    {
      title: "Four ways to add a project",
      body: "Add a local folder, clone a Git repository (optionally a single branch), connect an SSH host, or start from a template.",
    },
    {
      title: "Project templates",
      body: "Scaffold a new project from a template that gives Claude Code, Codex, Gemini CLI, or OpenCode a prompt, or runs a setup command. A Next.js template is built in, and you can add your own.",
    },
    {
      title: "Services keep running after you quit",
      body: "Quit or update lpm and your dev servers stay up. Reopen it and lpm finds them again. A setting stops them on quit instead.",
      note: "Terminals keep running through an update, and through a quit while an agent is mid-task unless you turn that off. Otherwise they end on quit, and nothing survives a reboot.",
    },
    {
      title: "Profiles",
      body: "Save named groups of services and start exactly that set. Start remembers the profile you used last.",
    },
    {
      title: "Toggle single services",
      body: "Start or stop any one service while the rest keep running. Services it depends on start first, in order.",
    },
    {
      title: "Live output with real ports",
      body: "Each service gets its own read-only output tab showing the ports it is actually listening on. The All tab shows every service side by side.",
    },
    {
      title: "Port conflicts, explained",
      body: "When a port is taken, lpm names the holder, whether another lpm project or a process and its PID, and can stop it and start yours in one click.",
      note: "lpm checks ports. It doesn't assign or isolate them.",
      href: PORT_IN_USE_PATH,
      linkLabel: "How to free a busy port",
    },
    {
      title: "Open in the browser",
      body: "Open localhost on the port a running service is really listening on, from the project's right-click menu or the service tab.",
    },
    {
      title: "Four ways to run an action",
      body: "In a new or reused terminal, once with the output in a pop-up, typed into the current terminal, or in the background with a live card you can cancel or copy.",
    },
    {
      title: "Suggested actions",
      body: "Start from templates or from suggestions found in your project: package.json scripts, Makefile targets, just recipes, and Cargo, Go, and Python test commands.",
    },
    {
      title: "Inputs and confirmations",
      body: "An action can ask for values before it runs, such as free text, a choice, or a hidden secret, and ask you to confirm risky commands like deploys.",
    },
    {
      title: "Shortcuts, menus, and colors",
      body: "Give any action its own keyboard shortcut, drag actions into split buttons or dropdown menus, and style them with an emoji and a color.",
    },
    {
      title: "Mini apps",
      body: "Turn an action into a page of your own, such as a dashboard, a chart, or a list built from what a project command prints. Point at its button for a quick card, or click it to open the page in a tab of its own, where it keeps running and can run the project's actions.",
      since: "0.7.65",
      href: lessonPath("mini-apps"),
      linkLabel: "Watch the mini apps lesson",
    },
    {
      title: "AI-drafted config and actions",
      body: "Let Claude Code, Codex, Gemini CLI, or OpenCode inspect a project and draft its services, actions, and profiles, or describe an action in plain words. Nothing is saved until you review it.",
    },
    {
      title: "Form or source editor",
      body: "Edit a project in a form, or switch to the source with autocomplete, inline validation, and ⌘S (Ctrl+S on Windows and Linux) to save. Edits made outside lpm show up right away.",
    },
    {
      title: "Personal, team, and global setups",
      body: "Keep settings just for you, share them with everyone who clones the repo through a checked-in config file, or add actions and terminals to every project.",
    },
    {
      title: "Open in your editor",
      body: "Open a project in Cursor, VS Code, Windsurf, Zed, WebStorm, or Sublime Text, in a terminal app, or in your file manager: on macOS that includes Xcode, iTerm, Ghostty, Warp, and Finder, and on Windows, Windows Terminal, Git Bash, and File Explorer. Only apps you have installed are listed.",
    },
    {
      title: "Customizable project rows",
      body: "Choose what each project row shows: the branch, the pull request and its checks, lines changed, changed files, the last commit, unpushed commits, ports, and the version. Drag details onto a copy of the row, on up to four lines, left or right, and every project follows.",
      href: lessonPath("project-rows"),
      linkLabel: "Watch the project rows lesson",
    },
    {
      title: "An About for each copy",
      body: "Write a few lines on what a project or copy is for, with links to its ticket, Slack thread or pull request. Each link shows as its site's icon beside the name in the sidebar, named from its address, and resting on the icons shows the whole note. Write it when you duplicate, from the right-click menu, from lpm Link, or with lpm about.",
      href: lessonPath("project-about"),
      linkLabel: "Watch the Project About lesson",
    },
    {
      title: "Folders and work statuses",
      body: "Group projects into collapsible sidebar folders, drag to reorder, and tag projects In progress, Blocked, Review, Done, or your own emoji status.",
    },
    {
      title: "Archive a project",
      body: "Archive a project you're done with: it leaves the sidebar, its services stop, and its automations pause, while its config, notes, and folder stay. More → Archive shows the space each one takes, frees disk space by deleting packages and build files, which the next Start or build brings back, and brings a project back, or opens it without unarchiving.",
      since: "0.7.62",
      href: lessonPath("archive-projects"),
      linkLabel: "Watch the archiving lesson",
    },
    {
      title: "Free up disk space",
      body: "More → Disk space shows what your projects and developer tools take up: build files, download caches, node_modules, Docker's build cache, and old simulators. lpm ticks what comes back by itself, marks what can't be restored, and leaves your code and Git history alone. Turn on Clean up automatically to have it done every day, week, or month.",
      since: "0.8.2",
      href: lessonPath("mac-storage-full"),
      linkLabel: "Watch the disk space lesson",
    },
    {
      title: "Fast switching",
      body: "Jump straight to a project, flip between recent ones like switching apps, and hide or resize the sidebar.",
      keys: ["⌘1–9", "⌃Tab", "⌘B"],
    },
  ],
};
