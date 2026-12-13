import type { Preset } from "./claude-items";

type CodexGroup = "model" | "project" | "usage" | "session";

export type CodexItem = {
  id: string;
  group: CodexGroup;
  label: string;
  description: string;
  sample: string;
  enterprise?: boolean;
};

export const CODEX_VERSION = "0.177.3";

export const CODEX_DEFAULT = ["model-with-reasoning", "current-dir", "thread-name"];

export type CodexState = { items: string[]; useColors: boolean };

export const CODEX_DEFAULTS: CodexState = { items: CODEX_DEFAULT, useColors: true };

export const CODEX_ITEMS: CodexItem[] = [
  {
    id: "model",
    group: "model",
    label: "Model",
    description: "Current model name",
    sample: "gpt-5.6-sol",
  },
  {
    id: "model-with-reasoning",
    group: "model",
    label: "Model + reasoning",
    description: "Model name with its reasoning level",
    sample: "gpt-5.6-sol high",
  },
  {
    id: "reasoning",
    group: "model",
    label: "Reasoning",
    description: "Current reasoning level",
    sample: "high",
  },
  {
    id: "fast-mode",
    group: "model",
    label: "Fast mode",
    description: "Processing tier for the current model",
    sample: "Fast on",
  },
  {
    id: "provider",
    group: "model",
    label: "Provider",
    description: "Model provider for the thread",
    sample: "openai",
  },
  {
    id: "profile",
    group: "model",
    label: "Profile",
    description: "Config profile from --profile, when set",
    sample: "work",
  },
  {
    id: "current-dir",
    group: "project",
    label: "Current directory",
    description: "Working directory",
    sample: "~/Projects/lpm",
  },
  {
    id: "project-name",
    group: "project",
    label: "Project",
    description: "Project name, when detected",
    sample: "lpm",
  },
  {
    id: "hostname",
    group: "project",
    label: "Hostname",
    description: "This computer's name",
    sample: "my-mac",
  },
  {
    id: "git-branch",
    group: "project",
    label: "Git branch",
    description: "Current branch, in a Git repo",
    sample: "main",
  },
  {
    id: "pull-request-number",
    group: "project",
    label: "Pull request",
    description: "Open PR for the current branch",
    sample: "PR #482",
  },
  {
    id: "branch-changes",
    group: "project",
    label: "Branch changes",
    description: "Committed changes against the default branch",
    sample: "+128 -34",
  },
  {
    id: "context-remaining",
    group: "usage",
    label: "Context left",
    description: "Share of the context window left",
    sample: "Context 72% left",
  },
  {
    id: "context-used",
    group: "usage",
    label: "Context used",
    description: "Share of the context window used",
    sample: "Context 28% used",
  },
  {
    id: "context-window-size",
    group: "usage",
    label: "Context size",
    description: "Context window size in tokens",
    sample: "1.05M context",
  },
  {
    id: "five-hour-limit",
    group: "usage",
    label: "5-hour limit",
    description: "Usage left on the primary limit",
    sample: "5h 84% left",
  },
  {
    id: "weekly-limit",
    group: "usage",
    label: "Weekly limit",
    description: "Usage left on the secondary limit",
    sample: "Weekly 63% left",
  },
  {
    id: "used-tokens",
    group: "usage",
    label: "Tokens used",
    description: "Tokens used this session",
    sample: "18.4K tokens",
  },
  {
    id: "total-input-tokens",
    group: "usage",
    label: "Input tokens",
    description: "Input tokens this session",
    sample: "In 16.8K",
  },
  {
    id: "total-output-tokens",
    group: "usage",
    label: "Output tokens",
    description: "Output tokens this session",
    sample: "Out 1.6K",
  },
  {
    id: "thread-credits",
    group: "usage",
    label: "Thread credits",
    description: "Estimated credits (Enterprise workspaces only)",
    sample: "5.2 credits",
    enterprise: true,
  },
  {
    id: "estimated-thread-cost",
    group: "usage",
    label: "Thread cost",
    description: "Estimated cost in USD (Enterprise workspaces only)",
    sample: "~$0.21",
    enterprise: true,
  },
  {
    id: "run-state",
    group: "session",
    label: "Run state",
    description: "Ready, Working or Thinking",
    sample: "Working",
  },
  {
    id: "task-progress",
    group: "session",
    label: "Task progress",
    description: "Latest plan progress, once there is one",
    sample: "Tasks 3/4",
  },
  {
    id: "permissions",
    group: "session",
    label: "Permissions",
    description: "Permission profile or sandbox mode",
    sample: "Workspace write",
  },
  {
    id: "approval-mode",
    group: "session",
    label: "Approval mode",
    description: "Command approval mode",
    sample: "On request",
  },
  {
    id: "thread-name",
    group: "session",
    label: "Thread name",
    description: "Thread name, once it has one",
    sample: "Statusline setup",
  },
  {
    id: "thread-title",
    group: "session",
    label: "Thread title",
    description: "Thread title, or its ID when unnamed",
    sample: "Statusline setup",
  },
  {
    id: "thread-id",
    group: "session",
    label: "Thread ID",
    description: "The thread's ID, once it starts",
    sample: "019f8f…",
  },
  {
    id: "codex-version",
    group: "session",
    label: "Codex version",
    description: "Installed Codex version",
    sample: `v${CODEX_VERSION}`,
  },
  {
    id: "raw-output",
    group: "session",
    label: "Raw output",
    description: "Whether raw scrollback mode is on",
    sample: "raw output",
  },
  {
    id: "daybreak",
    group: "session",
    label: "Daybreak",
    description: "Whether Daybreak is on for the thread",
    sample: "Daybreak",
  },
  {
    id: "workspace-headline",
    group: "session",
    label: "Workspace headline",
    description: "Workspace notice (Enterprise workspaces only)",
    sample: "Review ready",
    enterprise: true,
  },
];

export const CODEX_GROUPS: { id: CodexGroup; label: string }[] = [
  { id: "model", label: "Model" },
  { id: "project", label: "Project & Git" },
  { id: "usage", label: "Context & limits" },
  { id: "session", label: "Session" },
];

export const CODEX_ITEM_BY_ID = new Map(CODEX_ITEMS.map((item) => [item.id, item]));

export const codexItemsFor = (ids: string[]) => ids.flatMap((id) => CODEX_ITEM_BY_ID.get(id) ?? []);

export const CODEX_PRESETS: Preset[] = [
  {
    id: "default",
    label: "Codex default",
    description: "What Codex shows before you change anything",
    items: CODEX_DEFAULT,
  },
  {
    id: "project",
    label: "Project",
    description: "Repo, branch, changes and context left",
    items: ["project-name", "git-branch", "branch-changes", "context-remaining"],
  },
  {
    id: "usage",
    label: "Usage",
    description: "Context and plan limits left",
    items: ["model-with-reasoning", "context-remaining", "five-hour-limit", "weekly-limit"],
  },
  {
    id: "detailed",
    label: "Detailed",
    description: "Model, place, run state, limits and tasks",
    items: [
      "model-with-reasoning",
      "current-dir",
      "git-branch",
      "run-state",
      "context-remaining",
      "five-hour-limit",
      "weekly-limit",
      "task-progress",
    ],
  },
];

export function buildCodexToml(items: string[], useColors: boolean) {
  const list = items.map((id) => `"${id}"`).join(", ");
  return [
    "[tui]",
    `status_line = [${list}]`,
    ...(useColors ? [] : ["status_line_use_colors = false"]),
  ].join("\n");
}

export const buildCodexCommand = (items: string[]) => `/statusline ${items.join(" ")}`;
