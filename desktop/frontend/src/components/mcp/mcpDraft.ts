import {
  AGENT_LABEL,
  type McpAgent,
  type McpEntryInput,
  type McpFormEntry,
  type McpGroup,
  type McpServerForm,
  type McpServerInput,
  type McpServerList,
  type McpTransport,
} from "../../mcpServers";
import type { PastedEntry, PastedServer } from "./mcpParse";

// The MCP server form's state: what it shows, how it turns into what
// save_mcp_server takes, and what's wrong with it before it's sent.

export interface McpEntryDraft {
  id: number;
  key: string;
  // Read from the agent's shell environment, `value` naming the variable.
  fromShell: boolean;
  // Typed text, or the variable's name; "" with `hidden` keeps the value there.
  value: string;
  // A value is written in the file and wasn't sent here.
  hidden: boolean;
  // The key the kept value is under in the file.
  was: string | null;
}

export interface McpDraft {
  original: McpServerForm | null;
  name: string;
  group: McpGroup;
  private: boolean;
  transport: McpTransport;
  command: string;
  // One argument per line.
  args: string;
  url: string;
  env: McpEntryDraft[];
  headers: McpEntryDraft[];
  agents: McpAgent[];
}

export interface McpIssue {
  field: "name" | "command" | "url" | "env" | "headers" | "agents";
  text: string;
}

let nextId = 1;

export function blankEntry(key = "", value = ""): McpEntryDraft {
  return { id: nextId++, key, fromShell: false, value, hidden: false, was: null };
}

function entryOf(e: McpFormEntry): McpEntryDraft {
  return {
    id: nextId++,
    key: e.key,
    fromShell: e.fromShell !== null,
    value: e.fromShell ?? e.value ?? "",
    hidden: e.hidden,
    was: e.hidden ? e.key : null,
  };
}

// `${NAME}` alone is a shell variable; anything else is the value itself.
function pastedEntry(e: PastedEntry): McpEntryDraft {
  const shell = /^\$\{([A-Za-z_][A-Za-z0-9_]*)\}$/.exec(e.value);
  return { ...blankEntry(e.key, shell ? shell[1] : e.value), fromShell: !!shell };
}

export function draftOf(form: McpServerForm): McpDraft {
  return {
    original: form,
    name: form.name,
    group: form.group,
    private: form.private,
    transport: form.transport,
    command: form.command,
    args: form.args.join("\n"),
    url: form.url,
    env: form.env.map(entryOf),
    headers: form.headers.map(entryOf),
    agents: [...form.agents],
  };
}

export function newDraft(hasProject: boolean): McpDraft {
  return {
    original: null,
    name: "",
    group: hasProject ? "project" : "global",
    private: false,
    transport: "stdio",
    command: "",
    args: "",
    url: "",
    env: [],
    headers: [],
    agents: ["claude", "codex"],
  };
}

export function withPasted(d: McpDraft, p: PastedServer): McpDraft {
  return {
    ...d,
    name: d.name || (p.name ?? "").replace(/[^A-Za-z0-9_-]/g, "-"),
    transport: p.transport,
    command: p.command,
    args: p.args.join("\n"),
    url: p.url,
    env: p.env.map(pastedEntry),
    headers: p.headers.map(pastedEntry),
    agents: p.transport === "sse" ? d.agents.filter((a) => a !== "codex") : d.agents,
  };
}

function entriesInput(list: McpEntryDraft[]): McpEntryInput[] {
  return list
    .filter((e) => e.key.trim() || e.value.trim())
    .map((e) => ({
      key: e.key.trim(),
      value: e.fromShell || (e.hidden && e.value === "") ? null : e.value,
      fromShell: e.fromShell ? e.value.trim() : null,
      was: e.hidden && e.value === "" && !e.fromShell ? e.was : null,
    }));
}

export function argsOf(text: string): string[] {
  return text
    .split("\n")
    .map((a) => a.trim())
    .filter(Boolean);
}

export function draftInput(d: McpDraft): McpServerInput {
  const stdio = d.transport === "stdio";
  return {
    name: d.name.trim(),
    previous: d.original?.key ?? null,
    group: d.group,
    private: d.group === "project" && d.private,
    transport: d.transport,
    command: stdio ? d.command.trim() : "",
    args: stdio ? argsOf(d.args) : [],
    url: stdio ? "" : d.url.trim(),
    env: stdio ? entriesInput(d.env) : [],
    headers: stdio ? [] : entriesInput(d.headers),
    agents: d.agents,
    base: d.original?.base ?? {},
  };
}

// The same edit over the server as its files hold it now, so another save knows
// what it replaces. Gone from them, it's a new server. A value it kept that isn't
// written there any more has to be typed again.
export function rebased(d: McpDraft, now: McpServerForm | null): McpDraft {
  const kept = (list: McpEntryDraft[], there: McpFormEntry[] = []) =>
    list.map((e) =>
      e.hidden && !there.some((t) => t.hidden && t.key === e.was) ? { ...e, hidden: false, was: null } : e,
    );
  return { ...d, original: now, env: kept(d.env, now?.env), headers: kept(d.headers, now?.headers) };
}

// Whether two drafts would save the same server, whatever it replaces.
export function sameEdit(a: McpDraft, b: McpDraft): boolean {
  const plain = (d: McpDraft) => JSON.stringify({ ...draftInput(d), base: null, previous: null });
  return plain(a) === plain(b);
}

export function isDirty(d: McpDraft): boolean {
  return !sameEdit(d, d.original ? draftOf(d.original) : newDraft(d.group === "project"));
}

// Why an agent can't be picked for what the form holds, else null.
export function agentBlock(agent: McpAgent, d: McpDraft): string | null {
  if (agent !== "codex") return null;
  if (d.transport === "sse") return "Codex doesn't support SSE servers.";
  if (d.group === "project" && d.private) return "Codex has no servers kept just for you in one project.";
  const renamed = d.env.find((e) => e.fromShell && e.value.trim() && e.value.trim() !== e.key.trim());
  if (d.transport === "stdio" && renamed) {
    return `Codex passes a shell variable only under its own name: ${renamed.key} must come from $${renamed.key}.`;
  }
  return null;
}

const NAME = /^[A-Za-z0-9_-]{1,64}$/;
const VAR = /^[A-Za-z_][A-Za-z0-9_]*$/;
const HEADER = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;

function entriesIssue(list: McpEntryDraft[], field: "env" | "headers"): McpIssue | null {
  const seen = new Set<string>();
  for (const e of list) {
    const key = e.key.trim();
    if (!key && !e.value.trim()) continue;
    const valid = field === "env" ? VAR.test(key) : HEADER.test(key);
    if (!valid) {
      return {
        field,
        text: key ? `${key} can't be a ${field === "env" ? "variable" : "header"} name.` : "Give every value a name.",
      };
    }
    if (seen.has(key.toLowerCase())) return { field, text: `${key} is there twice.` };
    seen.add(key.toLowerCase());
    if (e.fromShell && !VAR.test(e.value.trim())) {
      return { field, text: `Name the shell variable ${key} comes from.` };
    }
    if (!e.fromShell && !e.hidden && e.value === "") return { field, text: `Type a value for ${key}.` };
  }
  return null;
}

export function draftIssue(d: McpDraft, list: McpServerList | null): McpIssue | null {
  const name = d.name.trim();
  if (!name) return { field: "name", text: "Name the server." };
  if (name !== d.original?.name && !NAME.test(name)) {
    return { field: "name", text: "Use letters, digits, - and _ in the name." };
  }
  const key = `${d.group}:${name}`;
  if (key !== d.original?.key && list?.servers.some((r) => r.key === key)) {
    return { field: "name", text: `There's already a server named ${name} ${d.group === "project" ? "in this project" : "in Global"}.` };
  }
  if (d.transport === "stdio") {
    if (!d.command.trim()) return { field: "command", text: "Type the command that starts the server." };
    const issue = entriesIssue(d.env, "env");
    if (issue) return issue;
  } else {
    if (!/^https?:\/\/\S+$/.test(d.url.trim())) return { field: "url", text: "Type the server's address, starting with https://." };
    const issue = entriesIssue(d.headers, "headers");
    if (issue) return issue;
  }
  if (d.agents.length === 0) return { field: "agents", text: "Pick at least one agent." };
  const blocked = d.agents.find((a) => agentBlock(a, d));
  if (blocked) return { field: "agents", text: agentBlock(blocked, d)! };
  return null;
}

const SECRETISH = /key|token|secret|pass|auth|credential|cookie|pat\b|^pat|sk_/i;

export const isSecretName = (key: string): boolean => SECRETISH.test(key);

// A key, token or password that is, or on saving would be, in the file as text.
export function isSecretText(e: McpEntryDraft): boolean {
  if (e.fromShell || (e.value === "" && !e.hidden) || e.value.includes("${")) return false;
  return isSecretName(e.key) || /^\S{20,}$/.test(e.value);
}

// The variable an entry reads from the shell unless told another: its own name,
// spelled the way a shell takes one.
export const shellNameOf = (key: string): string =>
  !key || VAR.test(key) ? key : key.replace(/[^A-Za-z0-9_]/g, "_").replace(/^(?=\d)/, "_").toUpperCase();

export const fromShell = (e: McpEntryDraft): Partial<McpEntryDraft> => ({ fromShell: true, value: shellNameOf(e.key) });

// Secret-looking values typed into a file that's usually committed, which the
// form asks about before saving.
export function committedSecrets(d: McpDraft): string[] {
  if (d.group !== "project" || d.private) return [];
  const list = d.transport === "stdio" ? d.env : d.headers;
  return list
    .filter((e) => e.value !== "" && isSecretText(e))
    .map((e) => e.key.trim())
    .filter(Boolean);
}

export function agentsLabel(agents: McpAgent[]): string {
  return agents.map((a) => AGENT_LABEL[a]).join(" and ");
}

// The files a save writes, as the project or ~ names them.
export function savedFiles(d: McpDraft): string[] {
  return d.agents.map((agent) => {
    if (d.group === "global") return agent === "claude" ? "~/.claude.json" : "~/.codex/config.toml";
    if (agent === "codex") return ".codex/config.toml";
    return d.private ? "~/.claude.json" : ".mcp.json";
  });
}

export function savedIn(d: McpDraft): string {
  const files = savedFiles(d).map((file) => (d.group === "project" && file === "~/.claude.json" ? `${file} (this folder)` : file));
  return files.length ? `Saved in ${files.join(" and ")}` : "";
}
