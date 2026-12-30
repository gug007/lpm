import type { Situation } from "@/components/vs/situation-list";

export const SITUATIONS: Situation[] = [
  {
    question: "I run one or two sessions",
    answer:
      "Windows Terminal. It comes with Windows 11 and runs both agents. Two settings make it ring and flash the taskbar when Claude Code needs you.",
  },
  {
    question: "I lose track of who needs me",
    answer:
      "To stay in an ordinary terminal, Intelligent Terminal or Warp. To see agents by project, beside their dev servers, lpm. To answer requests from one list, Pane. Orca, Herdr and T3 Code mark a waiting agent too. If you only use Claude Code, try the command claude agents first.",
  },
  {
    question: "My agents need the dev servers running",
    answer:
      "lpm finds a project's dev servers when you add the folder and starts them together. In Pane, Claude can draft a run script for you. In Orca, T3 Code and Warp you save the commands once.",
  },
  {
    question: "Two agents work in one repo",
    answer:
      "Orca and Pane give every task its own worktree. lpm, Herdr, T3 Code and Warp make one when you ask. In any terminal, claude --worktree does it for Claude Code.",
  },
  {
    question: "My code is in WSL",
    answer:
      "Pane, Orca and T3 Code run your agents inside the distro. For a session or two, a WSL tab in Windows Terminal or Warp is enough. lpm runs a WSL folder's servers, terminals and agents in the distro too, but its chat view, Resume session and New worktree aren't ready for WSL yet.",
  },
  {
    question: "My PC has an ARM processor",
    answer:
      "Windows Terminal, Intelligent Terminal, Warp, Pane, Orca or T3 Code, which all have ARM64 builds. lpm, Herdr and WezTerm don't.",
  },
  {
    question: "I can only install signed apps",
    answer:
      "Not lpm yet, and not Pane or WezTerm. Windows Terminal and Intelligent Terminal come from Microsoft, and Warp, Orca, Herdr and T3 Code sign their Windows apps. Herdr installs with a PowerShell command, which a managed PC may block.",
  },
];
