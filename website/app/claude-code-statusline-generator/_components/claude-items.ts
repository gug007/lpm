export type AnsiColor =
  | "default"
  | "dim"
  | "red"
  | "green"
  | "yellow"
  | "blue"
  | "magenta"
  | "cyan"
  | "orange";

export const ANSI_COLORS: {
  id: AnsiColor;
  label: string;
  code: string;
  className: string;
}[] = [
  { id: "default", label: "Default", code: "0", className: "text-zinc-200" },
  { id: "dim", label: "Dim", code: "2", className: "text-zinc-500" },
  { id: "red", label: "Red", code: "31", className: "text-red-400" },
  { id: "green", label: "Green", code: "32", className: "text-green-400" },
  { id: "yellow", label: "Yellow", code: "33", className: "text-yellow-300" },
  { id: "blue", label: "Blue", code: "34", className: "text-blue-400" },
  { id: "magenta", label: "Magenta", code: "35", className: "text-fuchsia-400" },
  { id: "cyan", label: "Cyan", code: "36", className: "text-cyan-300" },
  { id: "orange", label: "Orange", code: "38;5;209", className: "text-[#F09978]" },
];

export const ansiClassName = (color: AnsiColor) =>
  ANSI_COLORS.find((entry) => entry.id === color)?.className ?? "text-zinc-200";

export type ClaudeVar =
  | "dir"
  | "path"
  | "model"
  | "branch"
  | "ctx"
  | "bar"
  | "five"
  | "week"
  | "left"
  | "five_reset"
  | "week_reset"
  | "cost"
  | "dur"
  | "lines"
  | "effort"
  | "version"
  | "pr";

type ClaudeGroup = "project" | "model" | "usage" | "extras";

export const CLAUDE_GROUPS: { id: ClaudeGroup; label: string }[] = [
  { id: "project", label: "Project & Git" },
  { id: "model", label: "Model & session" },
  { id: "usage", label: "Context & usage" },
  { id: "extras", label: "Extras" },
];

export type ClaudeItem = {
  id: string;
  label: string;
  group: ClaudeGroup;
  description: string;
  sample: string;
  icon: string;
  color: AnsiColor;
  value: string;
  prefix?: string;
  suffix?: string;
  needs: ClaudeVar[];
};

export const CUSTOM_TEXT_ID = "text";
export const CUSTOM_TEXT_MAX = 30;
export const DEFAULT_CUSTOM_TEXT = "ship it";

export const CLAUDE_ITEMS: ClaudeItem[] = [
  {
    id: "folder",
    label: "Folder",
    group: "project",
    description: "Name of the folder Claude Code works in",
    sample: "lpm",
    icon: "📁",
    color: "cyan",
    value: "${dir##*/}",
    needs: ["dir"],
  },
  {
    id: "path",
    label: "Full path",
    group: "project",
    description: "Working directory, with ~ for your home folder",
    sample: "~/Projects/lpm",
    icon: "📂",
    color: "cyan",
    value: "$path",
    needs: ["dir", "path"],
  },
  {
    id: "model",
    label: "Model",
    group: "model",
    description: "The model's display name",
    sample: "Opus",
    icon: "✳",
    color: "orange",
    value: "$model",
    needs: ["model"],
  },
  {
    id: "branch",
    label: "Git branch",
    group: "project",
    description: "Current branch, read with git",
    sample: "main",
    icon: "🌿",
    color: "green",
    value: "$branch",
    needs: ["dir", "branch"],
  },
  {
    id: "context",
    label: "Context used",
    group: "usage",
    description: "Share of the context window used",
    sample: "42",
    icon: "🧠",
    color: "yellow",
    value: "$ctx",
    prefix: "ctx ",
    suffix: "%",
    needs: ["ctx"],
  },
  {
    id: "context-bar",
    label: "Context bar",
    group: "usage",
    description: "Context used as a 10-block bar",
    sample: "████░░░░░░",
    icon: "🧠",
    color: "yellow",
    value: "$bar",
    suffix: " $ctx%",
    needs: ["ctx", "bar"],
  },
  {
    id: "five-hour",
    label: "5-hour usage",
    group: "usage",
    description: "Share of the 5-hour limit used (Pro, Max, Ultra)",
    sample: "23",
    icon: "⚡",
    color: "blue",
    value: "$five",
    prefix: "5h ",
    suffix: "%",
    needs: ["five"],
  },
  {
    id: "weekly",
    label: "Weekly usage",
    group: "usage",
    description: "Share of the weekly limit used (Pro, Max, Ultra)",
    sample: "41",
    icon: "📆",
    color: "blue",
    value: "$week",
    prefix: "7d ",
    suffix: "%",
    needs: ["week"],
  },
  {
    id: "five-hour-reset",
    label: "5-hour reset",
    group: "usage",
    description: "Time until the 5-hour limit resets (Pro, Max, Ultra)",
    sample: "2h 15m",
    icon: "🔄",
    color: "blue",
    value: "$five_reset",
    prefix: "resets ",
    needs: ["left", "five_reset"],
  },
  {
    id: "weekly-reset",
    label: "Weekly reset",
    group: "usage",
    description: "Time until the weekly limit resets (Pro, Max, Ultra)",
    sample: "3d 4h",
    icon: "🔄",
    color: "blue",
    value: "$week_reset",
    prefix: "resets ",
    needs: ["left", "week_reset"],
  },
  {
    id: "cost",
    label: "Session cost",
    group: "usage",
    description: "Estimated at list price",
    sample: "$1.42",
    icon: "💰",
    color: "green",
    value: "$cost",
    needs: ["cost"],
  },
  {
    id: "duration",
    label: "Session time",
    group: "model",
    description: "Time since the session started",
    sample: "47m",
    icon: "⏱",
    color: "default",
    value: "$dur",
    needs: ["dur"],
  },
  {
    id: "lines",
    label: "Lines changed",
    group: "model",
    description: "Lines added and removed this session",
    sample: "+156 -23",
    icon: "✏️",
    color: "magenta",
    value: "$lines",
    needs: ["lines"],
  },
  {
    id: "effort",
    label: "Effort",
    group: "model",
    description: "Reasoning effort, when the model has one",
    sample: "high",
    icon: "💭",
    color: "dim",
    value: "$effort",
    prefix: "effort ",
    needs: ["effort"],
  },
  {
    id: "version",
    label: "Claude Code version",
    group: "extras",
    description: "The version that runs the session",
    sample: "2.1.90",
    icon: "🏷",
    color: "dim",
    value: "$version",
    prefix: "v",
    needs: ["version"],
  },
  {
    id: "pr",
    label: "Pull request",
    group: "project",
    description: "Open PR for the branch, until it's merged or closed",
    sample: "1234",
    icon: "🔀",
    color: "magenta",
    value: "$pr",
    prefix: "PR #",
    needs: ["pr"],
  },
  {
    id: CUSTOM_TEXT_ID,
    label: "Custom text",
    group: "extras",
    description: "Your own label or symbol",
    sample: "",
    icon: "",
    color: "default",
    value: "",
    needs: [],
  },
];

export const CLAUDE_ITEM_BY_ID = new Map(CLAUDE_ITEMS.map((item) => [item.id, item]));

export const claudeItemsFor = (ids: string[]) =>
  ids.flatMap((id) => CLAUDE_ITEM_BY_ID.get(id) ?? []);

export type Preset = { id: string; label: string; description: string; items: string[] };

export const CLAUDE_PRESETS: Preset[] = [
  {
    id: "essentials",
    label: "Essentials",
    description: "Where you are and how full the context is",
    items: ["folder", "model", "branch", "context"],
  },
  {
    id: "usage",
    label: "Usage",
    description: "Context plus your plan's 5-hour and weekly limits",
    items: ["model", "context-bar", "five-hour", "weekly", "cost"],
  },
  {
    id: "session",
    label: "Session",
    description: "Branch, PR, cost and what changed this session",
    items: ["folder", "branch", "model", "cost", "duration", "lines", "pr"],
  },
  {
    id: "minimal",
    label: "Minimal",
    description: "Just the model and a context bar",
    items: ["model", "context-bar"],
  },
];

export const SEPARATORS: { id: string; name: string; char: string }[] = [
  { id: "pipe", name: "Pipe", char: "|" },
  { id: "dot", name: "Dot", char: "·" },
  { id: "chevron", name: "Chevron", char: "›" },
  { id: "slash", name: "Slash", char: "/" },
  { id: "space", name: "Space", char: "" },
];

export const separatorChar = (id: string) =>
  SEPARATORS.find((entry) => entry.id === id)?.char ?? "|";
