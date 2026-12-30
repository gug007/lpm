import type { McpTransport } from "../../mcpServers";

// Reading what people paste into the MCP server form: a whole command line,
// as a README shows it, and a server's JSON from any agent's docs.

export const NO_SERVER_FOUND = "No server found in that. Paste its JSON or its mcp add command.";

export interface PastedEntry {
  key: string;
  value: string;
}

export interface PastedServer {
  name: string | null;
  transport: McpTransport;
  command: string;
  args: string[];
  url: string;
  env: PastedEntry[];
  headers: PastedEntry[];
  // How many more servers the snippet held, which the form leaves out.
  others: number;
}

// A command line split the way a POSIX shell splits it: quotes group, a
// backslash escapes, and quotes themselves go.
export function splitCommandLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let has = false;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === '"' && i + 1 < line.length) cur += line[++i];
      else cur += c;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      has = true;
    } else if (c === "\\" && i + 1 < line.length) {
      const next = line[++i];
      if (next !== "\n") {
        cur += next;
        has = true;
      }
    } else if (/\s/.test(c)) {
      if (has) out.push(cur);
      cur = "";
      has = false;
    } else {
      cur += c;
      has = true;
    }
  }
  if (has) out.push(cur);
  return out;
}

const ASSIGNMENT = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s;

// A pasted command line as the form's fields: `KEY=value` words before the
// command become environment variables.
export function fromCommandLine(line: string): { command: string; args: string[]; env: PastedEntry[] } | null {
  const words = splitCommandLine(line.trim());
  const env: PastedEntry[] = [];
  while (words.length > 1 && ASSIGNMENT.test(words[0])) {
    const [, key, value] = ASSIGNMENT.exec(words.shift()!)!;
    env.push({ key, value });
  }
  if (words.length === 0) return null;
  return { command: words[0], args: words.slice(1), env };
}

function strings(v: unknown): PastedEntry[] {
  if (!v || typeof v !== "object" || Array.isArray(v)) return [];
  return Object.entries(v as Record<string, unknown>).map(([key, value]) => ({
    key,
    value: typeof value === "string" ? value : JSON.stringify(value),
  }));
}

function isServer(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const o = v as Record<string, unknown>;
  return ["command", "url", "httpUrl", "serverUrl"].some((k) => typeof o[k] === "string") || Array.isArray(o.command);
}

function serverOf(def: Record<string, unknown>): Omit<PastedServer, "name" | "others"> {
  const url = [def.url, def.httpUrl, def.serverUrl].find((u): u is string => typeof u === "string") ?? "";
  const kind = typeof def.type === "string" ? def.type.toLowerCase() : "";
  // OpenCode writes the command and its arguments as one list.
  const commandList = Array.isArray(def.command) ? def.command.filter((c): c is string => typeof c === "string") : null;
  if (url && !commandList && typeof def.command !== "string") {
    return {
      transport: kind === "sse" ? "sse" : "http",
      command: "",
      args: [],
      url,
      env: [],
      headers: strings(def.headers ?? def.http_headers),
    };
  }
  const args = Array.isArray(def.args) ? def.args.filter((a): a is string => typeof a === "string") : [];
  return {
    transport: "stdio",
    command: commandList ? (commandList[0] ?? "") : String(def.command ?? ""),
    args: commandList ? commandList.slice(1) : args,
    url: "",
    env: strings(def.env ?? def.environment),
    headers: [],
  };
}

// A server from a pasted snippet: `{"mcpServers": {"name": {…}}}` (Claude Code,
// Cursor, Gemini), `{"servers": …}` (VS Code), `{"mcp": …}` (OpenCode), a bare
// `{"name": {…}}`, or one definition on its own. Null when it holds none.
export function parseServerJson(text: string): PastedServer | null {
  const lenient = (t: string) => JSON.parse(t.replace(/,(\s*[}\]])/g, "$1"));
  let v: unknown;
  try {
    v = lenient(text.trim());
  } catch {
    try {
      v = lenient(`{${text.trim().replace(/,\s*$/, "")}}`);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  if (isServer(v)) return { name: null, ...serverOf(v), others: 0 };
  const top = v as Record<string, unknown>;
  const map = [top.mcpServers, top.servers, top.mcp, top.mcp_servers, top].find(
    (m) => m && typeof m === "object" && !Array.isArray(m) && Object.values(m).some(isServer),
  ) as Record<string, unknown> | undefined;
  if (!map) return null;
  const named = Object.entries(map).filter(([, def]) => isServer(def));
  const [name, def] = named[0];
  return { name, ...serverOf(def as Record<string, unknown>), others: named.length - 1 };
}

const ADD_FLAGS_WITH_VALUE = new Set([
  "-s",
  "--scope",
  "-t",
  "--transport",
  "-e",
  "--env",
  "-H",
  "--header",
  "--url",
  "--bearer-token-env-var",
  "--timeout",
  "--description",
  "--include-tools",
  "--exclude-tools",
  "--client-id",
  "--callback-port",
]);

// `claude mcp add`, `codex mcp add` or `gemini mcp add`, as a README shows it.
export function fromAddCommand(line: string): PastedServer | null {
  const words = splitCommandLine(line.trim());
  const cli = (words[0] ?? "").split(/[\\/]/).pop() ?? "";
  if (!["claude", "codex", "gemini"].includes(cli) || words[1] !== "mcp" || words[2] !== "add") return null;
  const env: PastedEntry[] = [];
  const headers: PastedEntry[] = [];
  const positional: string[] = [];
  let transport: McpTransport | null = null;
  let url = "";
  let i = 3;
  // Once the name and a command are in, the rest are the command's own words;
  // flags can still follow a URL.
  const commandStarted = () => positional.length >= 2 && !/^https?:\/\//.test(positional[1]);
  for (; i < words.length && !commandStarted(); i++) {
    const w = words[i];
    if (w === "--") {
      i++;
      break;
    }
    const [flag, inline] = w.startsWith("--") && w.includes("=") ? [w.slice(0, w.indexOf("=")), w.slice(w.indexOf("=") + 1)] : [w, null];
    if (!ADD_FLAGS_WITH_VALUE.has(flag)) {
      if (!w.startsWith("-")) positional.push(w);
      continue;
    }
    const value = inline ?? words[++i] ?? "";
    if (flag === "-e" || flag === "--env") {
      const m = ASSIGNMENT.exec(value);
      if (m) env.push({ key: m[1], value: m[2] });
    } else if (flag === "-H" || flag === "--header") {
      const at = value.indexOf(":");
      if (at > 0) headers.push({ key: value.slice(0, at).trim(), value: value.slice(at + 1).trim() });
    } else if (flag === "-t" || flag === "--transport") {
      transport = value === "sse" ? "sse" : value === "http" ? "http" : "stdio";
    } else if (flag === "--url") {
      url = value;
    } else if (flag === "--bearer-token-env-var") {
      headers.push({ key: "Authorization", value: `Bearer \${${value}}` });
    }
  }
  const rest = [...positional, ...words.slice(i)];
  const name = rest.shift() ?? null;
  if (!url && rest.length > 0 && /^https?:\/\//.test(rest[0]) && transport !== "stdio") url = rest.shift()!;
  if (url) {
    return { name, transport: transport === "sse" ? "sse" : "http", command: "", args: [], url, env: [], headers, others: 0 };
  }
  if (rest.length === 0) return null;
  return { name, transport: "stdio", command: rest[0], args: rest.slice(1), url: "", env, headers: [], others: 0 };
}

// Anything pasted that describes a whole server: JSON, or an `mcp add` line.
export function parsePasted(text: string): PastedServer | null {
  return text.trim().startsWith("{") || text.trim().startsWith('"') ? parseServerJson(text) : fromAddCommand(text);
}
