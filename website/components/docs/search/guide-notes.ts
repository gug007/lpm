import {
  AI_AGENTS_PATH,
  AUTOMATIONS_PATH,
  BEST_AGENT_APPS_PATH,
  BEST_TERMINAL_MAC_PATH,
  CHAT_VIEW_PATH,
  CLAUDE_ACCOUNTS_PATH,
  CONDUCTOR_ALTERNATIVES_PATH,
  CONNECT_AGENTS_PATH,
  COPY_TEXT_PATH,
  GIT_TERMINAL_MAC_PATH,
  LIMIT_CALCULATOR_PATH,
  LINUX_HOST_PATH,
  LINUX_TERMINAL_DEVELOPERS_PATH,
  MAC_MINI_PATH,
  MAC_TERMINAL_DEVELOPERS_PATH,
  PARALLEL_PATH,
  PORT_IN_USE_PATH,
  PROCFILE_PATH,
  PROJECT_SIDEBAR_PATH,
  REVIEW_CHANGES_PATH,
  SHARE_TERMINAL_PATH,
  SKILLS_PATH,
  SSH_TERMINAL_MAC_PATH,
  STATUSLINE_GENERATOR_PATH,
  STATUSLINE_PATH,
  TOKEN_USAGE_PATH,
  WATCH_PATH,
  WEBSITE_LOGIN_PATH,
  WINDOWS_TERMINAL_DEVELOPERS_PATH,
  WORKTREE_AGENTS_PATH,
  WORKTREE_ALTERNATIVE_PATH,
} from "@/lib/links";

// What each guide in the footer answers, in the words people search for.
export const GUIDE_NOTES: Record<string, string> = {
  [BEST_TERMINAL_MAC_PATH]:
    "Ghostty, iTerm2, Warp, WezTerm, Kitty, Alacritty, Terminal.app and lpm compared: who each suits and what it costs.",
  [MAC_TERMINAL_DEVELOPERS_PATH]:
    "Run a full stack on a Mac: services found in your repo, a log tab for each, and project switching that keeps everything running.",
  [WINDOWS_TERMINAL_DEVELOPERS_PATH]:
    "Nine Windows terminals and apps for Claude Code and Codex compared, how to get an alert in Windows Terminal, and lpm on Windows 11 with Git Bash or WSL.",
  [LINUX_TERMINAL_DEVELOPERS_PATH]:
    "lpm on Linux as a .deb, .rpm or AppImage: dev servers found in your repo, and Claude Code and Codex beside them.",
  [PROJECT_SIDEBAR_PATH]:
    "Keep every project in a sidebar and switch without losing terminals, scrollback or running services.",
  [GIT_TERMINAL_MAC_PATH]:
    "Install Git, sign in with gh auth login, then review diffs, commit and open pull requests beside your dev servers.",
  [SSH_TERMINAL_MAC_PATH]:
    "ssh user@host, another port with ssh -p, hosts in ~/.ssh/config, Remote Login, and forwarding remote ports.",
  [SHARE_TERMINAL_PATH]:
    "Share a live shell, Claude Code or Codex. People open a link in a browser, and type only when you let them.",
  [REVIEW_CHANGES_PATH]:
    "See what Claude Code and Codex changed before you commit: every uncommitted change as one diff.",
  [PORT_IN_USE_PATH]:
    "Fix EADDRINUSE and “address already in use”: find the process holding port 3000 or any other, and free it.",
  [PROCFILE_PATH]:
    "Run a Procfile with a tab for every process, with every Foreman, Overmind and PM2 command next to its lpm one.",
  [AI_AGENTS_PATH]:
    "See which agent is working and which needs you, get a notification or a sound, and watch your plan limits.",
  [CHAT_VIEW_PATH]:
    "Read a Claude Code or Codex session as a chat: a line per step, diffs a click away, Copy on every reply.",
  [COPY_TEXT_PATH]:
    "Copy a reply without added line breaks, indents and ⏺ marks.",
  [WEBSITE_LOGIN_PATH]:
    "Let an agent sign in to Sentry, Linear or GitHub: you allow it, and lpm types the password and 2FA code.",
  [PARALLEL_PATH]:
    "Several Claude Code and Codex sessions at once, in tabs, project copies or Git worktrees.",
  [BEST_AGENT_APPS_PATH]:
    "Orca, T3 Code, Conductor, cmux, Herdr, Pane, Paseo, Warp, Claude Squad and lpm compared for running several agents at once.",
  [CONDUCTOR_ALTERNATIVES_PATH]:
    "Pane, T3 Code, Paseo, Orca, Paradev, lpm and four more apps like Conductor, with the ones for Windows and Linux.",
  [AUTOMATIONS_PATH]:
    "Run an agent nightly, on weekdays or every few hours, in a fresh copy or Git worktree, like cron.",
  [WATCH_PATH]:
    "Allow or deny permission prompts, answer questions and start new work by voice from your Apple Watch.",
  [CONNECT_AGENTS_PATH]:
    "Give agents the lpm CLI to start dev servers, read logs, wait for ports and make copies of a project.",
  [CLAUDE_ACCOUNTS_PATH]:
    "Use two or more Claude Code accounts at once, pin one to a project, and switch in the middle of a session.",
  [SKILLS_PATH]:
    "Create and edit Claude Code and Codex skills, with AI drafting the SKILL.md.",
  [TOKEN_USAGE_PATH]:
    "How much of your Claude Code or Codex plan is left: 5-hour and weekly limits, and tokens by project.",
  [LIMIT_CALCULATOR_PATH]:
    "Enter your 5-hour or weekly usage and see whether you will run out before it resets.",
  [STATUSLINE_PATH]:
    "Set up the Claude Code or Codex statusline, by hand or in lpm's visual editor.",
  [STATUSLINE_GENERATOR_PATH]:
    "Pick statusline items, preview them and copy a Claude Code script or Codex config.",
  [LINUX_HOST_PATH]:
    "Keep Claude Code and Codex running on a remote Linux server after SSH drops.",
  [MAC_MINI_PATH]:
    "Run agents on a Mac mini all day: install, sign in, stop it sleeping, and drive it from your laptop or phone.",
  [WORKTREE_ALTERNATIVE_PATH]:
    "Copy the whole project for another agent, with .env, node_modules and uncommitted edits, instead of a worktree.",
  [WORKTREE_AGENTS_PATH]:
    "What a new worktree leaves out, what .worktreeinclude brings along, and when a full copy fits better.",
};
