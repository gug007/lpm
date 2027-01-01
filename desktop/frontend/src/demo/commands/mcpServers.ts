import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import type {
  McpAgent,
  McpEntryInput,
  McpFormEntry,
  McpGroup,
  McpProblem,
  McpServerForm,
  McpServerInput,
  McpServerList,
  McpServerRow,
  McpTransport,
} from "../../mcpServers";
import { GLOBAL, project } from "./state";

// MCP servers in memory, by the rules the Rust side keeps (mcp_servers/): the
// global ones every project lists and each project's own, Claude Code switched
// per project and Codex everywhere, and values written in the file never
// leaving here.

interface Val {
  shell?: string;
  text?: string;
}

interface Server {
  name: string;
  group: McpGroup;
  private: boolean;
  transport: McpTransport;
  command: string;
  args: string[];
  url: string;
  env: [string, Val][];
  headers: [string, Val][];
  agents: McpAgent[];
  // Codex's own `enabled`, which covers every project.
  codexOn: boolean;
  version: number;
}

const global: Server[] = [];
const byProject = new Map<string, Server[]>();
// Claude Code servers switched off, by project.
const claudeOff = new Map<string, Set<string>>();
let seeded = false;

function sample(s: Partial<Server> & Pick<Server, "name" | "group">): Server {
  return {
    private: false,
    transport: "stdio",
    command: "",
    args: [],
    url: "",
    env: [],
    headers: [],
    agents: ["claude", "codex"],
    codexOn: true,
    version: 1,
    ...s,
  };
}

function seed() {
  if (seeded) return;
  seeded = true;
  global.push(
    sample({ name: "context7", group: "global", command: "npx", args: ["-y", "@upstash/context7-mcp"] }),
    sample({
      name: "figma",
      group: "global",
      transport: "http",
      url: "https://mcp.figma.com/mcp",
      headers: [["Authorization", { text: "Bearer ${FIGMA_TOKEN}" }]],
    }),
    sample({ name: "playwright", group: "global", command: "npx", args: ["@playwright/mcp@latest"], agents: ["codex"] }),
  );
}

function projectServers(name: string): Server[] | null {
  if (!name || name === GLOBAL || !project(name)) return null;
  let list = byProject.get(name);
  if (!list) {
    list = [
      sample({
        name: "postgres",
        group: "project",
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-postgres", "postgresql://localhost:5432/dev"],
        env: [
          ["PGUSER", { text: "dev" }],
          ["PGPASSWORD", { text: "demo-password-not-real" }],
        ],
        agents: ["claude"],
      }),
    ];
    byProject.set(name, list);
  }
  return list;
}

const valText = (v: Val) => (v.shell ? `\${${v.shell}}` : (v.text ?? ""));
const isLiteral = (v: Val) => !v.shell && !(v.text ?? "").includes("${");

function sources(p: string, s: Server, on: (a: McpAgent) => boolean) {
  const root = project(p)?.root ?? "~/project";
  return s.agents.map((agent) => {
    const scope = s.group === "global" ? "user" : s.private ? "local" : "project";
    const path =
      s.group === "global"
        ? agent === "claude"
          ? "~/.claude.json"
          : "~/.codex/config.toml"
        : agent === "claude"
          ? s.private
            ? "~/.claude.json"
            : `${root}/.mcp.json`
          : `${root}/.codex/config.toml`;
    const account = agent === "claude" && scope !== "project" ? "default" : "";
    return { id: `${agent}:${scope}:${account}`, agent, scope, account, path, on: on(agent), fingerprint: `v${s.version}` } as const;
  });
}

// The programs the sample computer has.
const INSTALLED = ["npx", "node", "npm", "bunx", "docker", "python3"];

function problem(s: Server, on: boolean): McpProblem | null {
  const program = s.command.trim().split(/\s+/)[0];
  if (on && s.transport === "stdio" && program && !INSTALLED.includes(program)) {
    return { kind: "missing", text: `${program} isn't installed, so no agent can start this server. Install it, or change the command.`, program };
  }
  const literal = [...s.env, ...s.headers].find(([k, v]) => isLiteral(v) && /key|token|secret|pass|auth/i.test(k));
  return literal ? { kind: "secret", text: `${literal[0]} is written in the file as plain text.` } : null;
}

function row(p: string, s: Server): McpServerRow {
  const hasProject = projectServers(p) !== null;
  const claudeHere = (agent: McpAgent) => agent === "claude" && hasProject;
  const on = (agent: McpAgent) => (agent === "codex" ? s.codexOn : !claudeOff.get(p)?.has(s.name));
  const switched = s.agents.filter((a) => claudeHere(a) || a === "codex");
  const here = switched.filter((a) => claudeHere(a) || s.group === "project");
  const targets = here.length ? here : switched;
  return {
    key: `${s.group}:${s.name}`,
    name: s.name,
    group: s.group,
    transport: s.transport,
    detail: s.transport === "stdio" ? [s.command, ...s.args].join(" ") : s.url,
    envKeys: s.env.map(([k]) => k),
    headerKeys: s.headers.map(([k]) => k),
    on: targets.length ? targets.every(on) : true,
    switchable: targets.length > 0,
    everywhere: targets.length > 0 && here.length === 0,
    agents: s.agents.map((agent) => ({
      agent,
      on: on(agent),
      everywhere: !(claudeHere(agent) || s.group === "project"),
      scope: s.group === "global" ? "user" : s.private ? "local" : "project",
    })),
    sources: sources(p, s, on),
    problem: problem(s, s.agents.some(on)),
    editable: true,
  };
}

function list(p: string): McpServerList {
  seed();
  const own = projectServers(p);
  const rows = [...(own ?? []), ...global]
    .map((s) => row(p, s))
    .sort((a, b) => (a.group === b.group ? a.name.localeCompare(b.name) : a.group === "project" ? -1 : 1));
  return { hasProject: own !== null, unsupported: null, servers: rows, errors: [], claudeTrusted: true, codexTrusted: true };
}

function find(p: string, key: string): { list: Server[]; server: Server } {
  seed();
  const [group, ...rest] = key.split(":");
  const name = rest.join(":");
  const list = group === "global" ? global : (projectServers(p) ?? []);
  const server = list.find((s) => s.name === name);
  if (!server) throw new Error("That server isn't there any more.");
  return { list, server };
}

function entries(vals: [string, Val][]): McpFormEntry[] {
  return vals.map(([key, v]) => ({
    key,
    value: v.shell || isLiteral(v) ? null : (v.text ?? ""),
    fromShell: v.shell ?? null,
    hidden: isLiteral(v),
  }));
}

function form(p: string, key: string): McpServerForm {
  const { server: s } = find(p, key);
  const shareable = (vals: [string, Val][]) =>
    Object.fromEntries(vals.map(([k, v]) => [k, isLiteral(v) ? `\${${k.toUpperCase()}}` : valText(v)]));
  const def =
    s.transport === "stdio"
      ? { type: "stdio", command: s.command, args: s.args, env: shareable(s.env) }
      : { type: s.transport, url: s.url, ...(s.headers.length ? { headers: shareable(s.headers) } : {}) };
  return {
    key,
    name: s.name,
    group: s.group,
    private: s.private,
    transport: s.transport,
    command: s.command,
    args: s.args,
    url: s.url,
    env: entries(s.env),
    headers: entries(s.headers),
    agents: [...s.agents],
    base: Object.fromEntries(row(p, s).sources.map((src) => [src.id, src.fingerprint])),
    json: JSON.stringify({ mcpServers: { [s.name]: def } }, null, 2),
  };
}

function vals(input: McpEntryInput[], old: [string, Val][]): [string, Val][] {
  return input.map((e) => {
    if (e.fromShell) return [e.key, { shell: e.fromShell }];
    if (e.value !== null) return [e.key, { text: e.value }];
    const kept = old.find(([k]) => k === (e.was ?? e.key));
    if (!kept) throw new Error(`Type a value for ${e.key}.`);
    return [e.key, kept[1]];
  });
}

function changed(p: string): McpServerList {
  emitEvent("mcp-servers-changed", p);
  return list(p);
}

function save(p: string, input: McpServerInput): McpServerList {
  const before = input.previous ? find(p, input.previous) : null;
  if (before && Object.values(input.base).some((v) => v !== `v${before.server.version}`)) throw new Error("modified");
  const target = input.group === "global" ? global : projectServers(p);
  if (!target) throw new Error("Open a project to add a server to it.");
  if (input.agents.includes("codex") && input.transport === "sse") throw new Error("Codex doesn't support SSE servers.");
  if (target.some((s) => s.name === input.name && s !== before?.server)) {
    throw new Error(`Claude Code already has a server named ${input.name} there.`);
  }
  const next: Server = {
    name: input.name,
    group: input.group,
    private: input.private,
    transport: input.transport,
    command: input.command,
    args: input.args,
    url: input.url,
    env: vals(input.env, before?.server.env ?? []),
    headers: vals(input.headers, before?.server.headers ?? []),
    agents: input.agents,
    codexOn: before?.server.codexOn ?? true,
    version: (before?.server.version ?? 0) + 1,
  };
  if (before) before.list.splice(before.list.indexOf(before.server), 1);
  target.push(next);
  return changed(p);
}

const str = (v: unknown) => String(v ?? "");

export const mcpServerCommands: CommandMap = {
  list_mcp_servers: ({ project: p }) => list(str(p)),
  get_mcp_server: ({ project: p, key }) => form(str(p), str(key)),
  save_mcp_server: ({ project: p, server }) => save(str(p), server as McpServerInput),
  remove_mcp_server: ({ project: p, key }) => {
    const { list: from, server } = find(str(p), str(key));
    from.splice(from.indexOf(server), 1);
    return changed(str(p));
  },
  set_mcp_server_enabled: ({ project: p, key, on, agent }) => {
    const { server } = find(str(p), str(key));
    const r = row(str(p), server);
    const codexOnly = agent === "codex" || (r.everywhere && !agent);
    if (codexOnly) server.codexOn = on === true;
    else {
      const off = claudeOff.get(str(p)) ?? new Set<string>();
      if (on) off.delete(server.name);
      else off.add(server.name);
      claudeOff.set(str(p), off);
      if (server.group === "project" && server.agents.includes("codex")) server.codexOn = on === true;
    }
    return changed(str(p));
  },
};
