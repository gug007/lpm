// What the app is and does, said once for the structured data and /llms.txt.
export const APP_DESCRIPTION =
  "A free, open-source desktop app for macOS, Windows and x86-64 Linux that starts, stops, duplicates, and switches between local dev projects, with a built-in terminal for running Claude Code, Codex, and other AI coding agents in parallel.";

// "lpm" alone is shared with unrelated companies in search, and this is the
// name people find us by, so the homepage title, structured data and the nav's
// logo use it too.
export const APP_NAME_QUALIFIER = "terminal";
export const APP_SEARCH_NAME = `lpm ${APP_NAME_QUALIFIER}`;

export const OPERATING_SYSTEMS =
  "macOS 12 or later, Windows 11 (x64), Linux (x86-64, glibc 2.35 or later)";

// lpm Link is one app on both stores (mobile/AGENTS.md keeps them at parity),
// so every label names the phone, never only the iPhone.
export const PHONE_APP_NAME = "lpm Link";
export const PHONE_APP_DEVICES = "iPhone, iPad and Android";
export const PHONE_APP_LABEL = "Phone app";

// The agents that report Working, Needs you and Done to lpm on their own: the
// status hooks in desktop/frontend/src-tauri/src/hooks/mod.rs. Claude Code and
// Codex lead because they also get fork and the model picker.
export const STATUS_AGENTS = [
  "Claude Code",
  "Codex",
  "Gemini CLI",
  "Cursor CLI",
  "OpenCode",
  "omp",
] as const;

export function listNames(names: readonly string[], conjunction = "and"): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${conjunction} ${names[names.length - 1]}`;
}

export const STATUS_AGENT_NAMES = listNames(STATUS_AGENTS);

// Their hooks have no such event, so copy that lists all four states says this.
export const STATUS_AGENT_GAPS =
  "Gemini CLI never shows Problem, and Cursor CLI never shows Needs you.";

// The agents whose past conversations Resume session lists:
// RESUMABLE_PROVIDERS in desktop/frontend/src/agentSession.ts.
export const RESUME_AGENTS = ["Claude Code", "Codex", "Gemini CLI", "OpenCode", "Cursor CLI"] as const;
export const RESUME_AGENT_NAMES = listNames(RESUME_AGENTS);
export const OTHER_RESUME_AGENT_NAMES = listNames(RESUME_AGENTS.slice(2));
export const STATUS_AGENT_CHOICES = listNames(STATUS_AGENTS, "or");
export const OTHER_STATUS_AGENT_NAMES = listNames(STATUS_AGENTS.slice(2));

export const FEATURE_LIST = [
  "Detects a project's dev servers when you add or clone it",
  "One-click start and stop for every service, with profiles",
  "Live output per service with listening ports and port-conflict checks",
  "Built-in terminals with Claude Code, Codex, Gemini, and OpenCode launchers",
  `Live ${STATUS_AGENT_NAMES} status with sounds and system notifications`,
  "Prompt composer with @ mentions, images, and slash-command autocomplete",
  "Duplicate a project or create Git worktrees to run agents in parallel",
  "Automations that run agent prompts, commands, or actions on a schedule, or when CI fails, a service crashes, an agent finishes, a pull request or email arrives, or an issue is assigned or labeled",
  "Review changes, AI commit messages, GitHub pull requests and GitLab merge requests",
  "Files tab with an editor, Git status, and editable diffs",
  "Claude Code and Codex token stats and plan-limit meters",
  "Multiple Claude Code accounts pinned per project",
  "SSH remote projects with port forwarding",
  "Control another computer running lpm or a Linux server from the app",
  "iPhone and Android companion with live terminals and push notifications, plus an Apple Watch app for answering agents",
  "lpm CLI and agent skills so coding agents can drive lpm",
];
