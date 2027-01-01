// MCP servers as the Skills tab's second view shows them: what
// list_mcp_servers answers, and what the edit form loads and sends back. A
// value written in an agent's file never comes here; the form only learns
// that one is there, and sends null to keep it.

export type McpAgent = "claude" | "codex";
export type McpGroup = "project" | "global";
export type McpScope = "user" | "local" | "project";
export type McpTransport = "stdio" | "http" | "sse";

export type McpProblemKind =
  | "unreadable"
  | "missing"
  | "approval"
  | "trust"
  | "differs"
  | "accounts"
  | "secret"
  | "shadowed"
  | "twice";

export interface McpProblem {
  kind: McpProblemKind;
  text: string;
  // `approval`: refused in Claude Code, rather than not answered yet.
  turnedDown?: boolean;
  // `missing`: the program that isn't on that computer, as the file names it.
  program?: string;
}

export interface McpAgentState {
  agent: McpAgent;
  on: boolean;
  // Its switch changes every project (Codex), not just this one.
  everywhere: boolean;
  scope: McpScope;
}

export interface McpSource {
  id: string;
  agent: McpAgent;
  scope: McpScope;
  account: string;
  path: string;
  on: boolean;
  fingerprint: string;
}

export interface McpServerRow {
  key: string;
  name: string;
  group: McpGroup;
  transport: McpTransport | null;
  detail: string;
  envKeys: string[];
  headerKeys: string[];
  on: boolean;
  switchable: boolean;
  everywhere: boolean;
  agents: McpAgentState[];
  sources: McpSource[];
  problem: McpProblem | null;
  editable: boolean;
}

export interface McpServerList {
  hasProject: boolean;
  unsupported: string | null;
  servers: McpServerRow[];
  errors: string[];
  claudeTrusted: boolean;
  codexTrusted: boolean;
}

export interface McpFormEntry {
  key: string;
  value: string | null;
  fromShell: string | null;
  hidden: boolean;
}

export interface McpServerForm {
  key: string;
  name: string;
  group: McpGroup;
  private: boolean;
  transport: McpTransport;
  command: string;
  args: string[];
  url: string;
  env: McpFormEntry[];
  headers: McpFormEntry[];
  agents: McpAgent[];
  base: Record<string, string>;
  json: string;
}

export interface McpEntryInput {
  key: string;
  value: string | null;
  fromShell: string | null;
  was: string | null;
}

export interface McpServerInput {
  name: string;
  previous: string | null;
  group: McpGroup;
  private: boolean;
  transport: McpTransport;
  command: string;
  args: string[];
  url: string;
  env: McpEntryInput[];
  headers: McpEntryInput[];
  agents: McpAgent[];
  base: Record<string, string>;
}

export const MCP_AGENTS: readonly McpAgent[] = ["claude", "codex"];

export const AGENT_LABEL: Record<McpAgent, string> = {
  claude: "Claude Code",
  codex: "Codex",
};

export const TRANSPORT_LABEL: Record<McpTransport, string> = {
  stdio: "Command",
  http: "HTTP URL",
  sse: "SSE URL",
};

export function rowsIn(list: McpServerList, group: McpGroup): McpServerRow[] {
  return list.servers.filter((r) => r.group === group);
}

export function matchesQuery(row: McpServerRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [row.name, row.detail, ...row.envKeys, ...row.headerKeys].some((t) => t.toLowerCase().includes(q));
}

// The row's own definition file, for Reveal: this project's, else the first.
export function sourcePath(row: McpServerRow): string | null {
  return row.sources.find((s) => s.scope === "project")?.path ?? row.sources[0]?.path ?? null;
}

// What the switch says it changes, for its label.
export function switchTitle(row: McpServerRow, hasProject: boolean): string {
  if (!row.switchable) {
    return hasProject ? "Can't be switched off here" : "Open a project to switch it off there";
  }
  const state = row.on ? "On" : "Off";
  return row.everywhere ? `${state} in every project (Codex has no per-project switch)` : `${state} in this project`;
}

// The agents a row's switch leaves alone, because theirs covers every project:
// switched from the row's menu instead.
export function everywhereAgents(row: McpServerRow): McpAgentState[] {
  return row.everywhere ? [] : row.agents.filter((a) => a.everywhere && a.agent === "codex");
}
