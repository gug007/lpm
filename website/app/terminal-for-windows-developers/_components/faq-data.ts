import type { FaqItem } from "@/components/vs/faq";

export const FAQ: FaqItem[] = [
  {
    question: "What is the best terminal for Claude Code on Windows?",
    answer:
      "For one or two sessions, Windows Terminal: it comes with Windows 11, and from version 1.25 Shift+Enter adds a new line in Claude Code. If you run several and lose track of who is waiting, pick one that shows each agent's status. Intelligent Terminal and Warp are terminals that do. lpm, which is ours, does too, and runs your dev servers beside the agents. If your code is in WSL, look at Pane, Orca or T3 Code. lpm has no ARM64 build and isn't code-signed yet.",
  },
  {
    question: "Does Claude Code need WSL or Git for Windows?",
    answer:
      "No. Claude Code runs on Windows itself, from Windows 10 version 1809, on x64 and ARM64. Anthropic recommends Git for Windows because it brings Git Bash, which Claude's Bash tool uses. Without it, Claude Code runs commands in PowerShell. lpm is different: it does need Git for Windows.",
  },
  {
    question: "Should I run Claude Code in Windows or in WSL?",
    answer:
      "Run it where your code is, because working across the two file systems is slow. Choose WSL 2 for Linux tools, or if you want Claude Code's sandbox, which doesn't work in Windows itself. Codex has a sandbox on both sides: OpenAI suggests the Windows one by default, and WSL 2 if your repositories already live there.",
  },
  {
    question: "Why doesn't Windows Terminal tell me when Claude Code is waiting?",
    answer:
      "By default, Claude Code sends desktop notifications only in Ghostty, Kitty and iTerm2, and nothing in Windows Terminal. Set preferredNotifChannel to terminal_bell in Claude Code's settings.json, and it rings a few seconds after Claude asks for permission, or about a minute after it finishes, if you haven't typed since. Windows Terminal Preview 1.26 can also turn that bell into a Windows notification.",
  },
  {
    question: "How do I add a new line in Claude Code on Windows?",
    answer:
      "Press Shift+Enter in Windows Terminal 1.25 or later, WezTerm or Warp. In an older Windows Terminal it isn't available, so press Ctrl+J, which works in every terminal.",
  },
  {
    question: "Can I run Claude Code and Codex side by side on Windows?",
    answer:
      "Yes, in all nine. In a plain terminal, open a tab for each. If both work on the same repo, give each its own Git worktree so they don't overwrite each other's files. Orca and Pane do that for every task, and lpm, Herdr, T3 Code and Warp do it when you ask.",
  },
  {
    question: "Does lpm work with WSL and PowerShell?",
    answer:
      "Yes, with limits. Add a WSL folder and its dev servers, terminals, agents and Git run inside the distro, but the chat view, Resume session and New worktree aren't ready for WSL yet. For plain terminals you can choose PowerShell, Command Prompt, Git Bash or a WSL distro under Settings → Terminal → Shell. In a Windows project, dev servers and agents always run in Git Bash, so commands work the same for everyone on the project.",
  },
  {
    question: "Why does SmartScreen warn about lpm's installer?",
    answer:
      "The Windows app is a beta and isn't code-signed yet, so SmartScreen doesn't recognize it. Choose More info, then Run anyway. To check the file first, compare its Get-FileHash output with the SHA-256 that GitHub shows beside the file on the release page.",
  },
  {
    question: "Is lpm free on Windows?",
    answer:
      "Yes. lpm is free and MIT-licensed on every system, with no account and no paid tier.",
  },
];
