import type { ClaudeVar } from "./claude-items";

type ReferenceField = { field: string; what: string; reads?: ClaudeVar };

export const FIELD_GROUPS: { title: string; fields: ReferenceField[] }[] = [
  {
    title: "Model and folders",
    fields: [
      { field: "model.display_name", what: "Model name, such as Opus", reads: "model" },
      {
        field: "workspace.current_dir",
        what: "Folder Claude Code works in (also cwd)",
        reads: "dir",
      },
      { field: "workspace.project_dir", what: "Folder the session started in" },
    ],
  },
  {
    title: "Context window",
    fields: [
      {
        field: "context_window.used_percentage",
        what: "Share of the context window used. Can be null early in a session",
        reads: "ctx",
      },
      {
        field: "context_window.remaining_percentage",
        what: "Share of the context window left. Can also be null early on",
      },
      { field: "context_window.context_window_size", what: "Context window size in tokens" },
    ],
  },
  {
    title: "Usage limits",
    fields: [
      {
        field: "rate_limits.five_hour.used_percentage",
        what: "5-hour limit used. Pro, Max and Ultra plans, after the first response",
        reads: "five",
      },
      {
        field: "rate_limits.seven_day.used_percentage",
        what: "Weekly limit used, on the same plans",
        reads: "week",
      },
      {
        field: "rate_limits.*.resets_at",
        what: "When that window resets, in Unix seconds",
        reads: "left",
      },
    ],
  },
  {
    title: "Session",
    fields: [
      { field: "cost.total_cost_usd", what: "Estimated session cost at list price", reads: "cost" },
      { field: "cost.total_duration_ms", what: "Time since the session started", reads: "dur" },
      {
        field: "cost.total_lines_added / _removed",
        what: "Lines changed in the session",
        reads: "lines",
      },
      {
        field: "effort.level",
        what: "Reasoning effort, from low to max. Absent when the model has none",
        reads: "effort",
      },
      {
        field: "pr.number",
        what: "Open pull request for the branch, gone once merged or closed",
        reads: "pr",
      },
      { field: "session_id", what: "Session ID, handy for naming cache files" },
    ],
  },
  {
    title: "Other",
    fields: [
      { field: "version", what: "Claude Code version", reads: "version" },
      { field: "vim.mode", what: "Vim mode, when it's on" },
    ],
  },
];

export const EXAMPLE_JSON = `{
  "session_id": "abc123...",
  "cwd": "/Users/you/Projects/lpm",
  "model": { "id": "claude-opus-5-5", "display_name": "Opus" },
  "workspace": {
    "current_dir": "/Users/you/Projects/lpm",
    "project_dir": "/Users/you/Projects/lpm"
  },
  "version": "2.1.90",
  "cost": {
    "total_cost_usd": 1.42,
    "total_duration_ms": 2820000,
    "total_lines_added": 156,
    "total_lines_removed": 23
  },
  "context_window": {
    "context_window_size": 200000,
    "used_percentage": 42,
    "remaining_percentage": 58
  },
  "effort": { "level": "high" },
  "rate_limits": {
    "five_hour": { "used_percentage": 23.5, "resets_at": 1797138000 },
    "seven_day": { "used_percentage": 41.2, "resets_at": 1797552000 }
  },
  "pr": { "number": 1234 }
}`;
