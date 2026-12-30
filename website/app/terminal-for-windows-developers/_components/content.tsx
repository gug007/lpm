import Link from "next/link";
import {
  Bot,
  Copy,
  GitPullRequest,
  Layers,
  LayoutGrid,
  ScanSearch,
} from "lucide-react";
import type { OsFeature } from "@/components/os-terminal/os-features";
import type { OsNote } from "@/components/os-terminal/os-notes";
import { PARALLEL_PATH } from "@/lib/links";
import { pcShortcut } from "@/lib/shortcuts";

const LINK =
  "font-medium text-gray-700 underline underline-offset-2 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white";

export const FEATURES: OsFeature[] = [
  {
    icon: Bot,
    title: "See which agent needs you",
    body: "One click opens Claude Code, Codex, Gemini CLI or OpenCode in the project folder. The sidebar shows who is working, done or waiting for you, with a chime and a Windows notification when one needs you.",
  },
  {
    icon: ScanSearch,
    title: "Dev servers found in your repo",
    body: "Add a folder and lpm reads its package.json, Procfile, Compose file, or Rails, Django, Go and Cargo setup, then fills in each dev server it finds. In a monorepo, each app it finds a start command for becomes its own service.",
  },
  {
    icon: LayoutGrid,
    title: "A log tab for every server",
    body: "Each one streams in its own tab, labeled with the ports it listens on. lpm checks ports when you press Start and offers to free a busy one.",
  },
  {
    icon: Copy,
    title: "A copy of the project for each agent",
    body: (
      <>
        Duplicate or New worktree gives each agent its own folder, terminals
        and services, so no two agents edit the same files. See how to{" "}
        <Link href={PARALLEL_PATH} className={LINK}>
          run Claude Code in parallel
        </Link>
        .
      </>
    ),
  },
  {
    icon: Layers,
    title: "Folders inside WSL",
    body: "Click + above your projects, choose WSL folder, then pick a distro and the folder. Its dev servers, terminals and the agents you open there run inside the distro, on the Linux path.",
  },
  {
    icon: GitPullRequest,
    title: "Review and commit what they changed",
    body: `Read every change in one diff, jump to a file with ${pcShortcut("⌘P")}, and let AI write the commit message. With the GitHub CLI installed and signed in, you can open the pull request from the same window.`,
  },
];

export const NOTES: OsNote[] = [
  {
    title: "Git for Windows comes first",
    body: "Services, agents and Git run in its Git Bash, and so do terminals unless you pick another shell. Install it before lpm, or commands fail to start. WSL projects need it too.",
  },
  {
    title: "A beta that isn't code-signed yet",
    body: "SmartScreen may warn the first time you run the installer. The steps above say what to click, and the questions below say how to check the file first.",
  },
  {
    title: "What keeps running",
    body: `Dev servers and agents keep running through an update. When you quit with ${pcShortcut("⌘Q")}, dev servers keep running, and if an agent is still working, lpm asks whether to leave it running. If none is, your terminal and agent tabs end.`,
  },
  {
    title: "WSL projects have limits",
    body: "The chat view, Resume session, New worktree and video answers aren't ready for WSL projects yet. Background actions, automations and AI commit messages run on the Windows side, so they need their tools installed there. After lpm restarts, open a new terminal in the distro to get agent status again.",
  },
  {
    title: "Copies take more space",
    body: "On a Mac a duplicate shares disk space with the original. On a normal Windows drive it's a full copy of the folder, so a worktree is the lighter choice.",
  },
  {
    title: "SSH is slower to open",
    body: "On an SSH project each terminal opens its own connection on Windows, where macOS and Linux share one per host.",
  },
  {
    title: "Your phone and your other computers",
    body: "lpm Link on your phone pairs with a Windows PC as it does with a Mac, but it can't wake the PC or open lpm while it's closed. To use this PC's projects from another computer, turn on Allow control under + → Another computer. Windows asks for a firewall permission the first time.",
  },
  {
    title: "What isn't on Windows",
    body: "There's no ARM64 build, and voice dictation relies on a Mac app.",
  },
];
