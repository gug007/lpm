import { AGENT_LABEL, everywhereAgents, type McpServerRow, type McpSource } from "../../mcpServers";
import { stripMarker } from "../../peer/markers";
import { guessHome, shortPath } from "../../toolkit";

// What the MCP servers view says about removing a server and switching it off:
// which files, which agents, and which computer. It names files, never what's
// written in them.

// The file as its reader would find it: from the project's folder, or from ~.
function fileName(s: McpSource): string {
  if (s.scope === "project") return s.agent === "claude" ? ".mcp.json" : ".codex/config.toml";
  // A Windows host's path keeps its look here, whichever computer reads it.
  return shortPath(s.path, guessHome(stripMarker(s.path), true));
}

const joined = new Intl.ListFormat("en", { type: "conjunction" });

export function serverFiles(row: McpServerRow): string {
  return joined.format([...new Set(row.sources.map(fileName))]);
}

const on = (host: string | null) => (host ? ` on ${host}` : "");

// `host` is what this computer calls the connected one the project is on, null
// for a project here.
export function removeTitle(row: McpServerRow, host: string | null): string {
  return row.group === "global" ? `Remove ${row.name} from every project${on(host)}?` : `Remove ${row.name}?`;
}

export function removeBody(row: McpServerRow, host: string | null): string {
  const where = `${serverFiles(row)}${on(host)}`;
  return `It's taken out of ${where}, with any keys written there. Agents already running keep it until they restart.`;
}

const RESTART = "Restart agents to pick it up.";

export interface SwitchedText {
  title: string;
  description?: string;
  // The agents that still run it in every project, for a button that turns them off too.
  still: McpServerRow["agents"];
}

// What flipping a row's own switch did, from the row as it is afterwards.
export function switchedText(row: McpServerRow, turnedOn: boolean, host: string | null): SwitchedText {
  const still = turnedOn ? [] : everywhereAgents(row).filter((a) => a.on);
  if (still.length === 0) {
    const where = row.everywhere ? "in every project" : "in this project";
    return { title: `${row.name} is ${turnedOn ? "on" : "off"} ${where}. ${RESTART}`, still };
  }
  const switched = row.agents.filter((a) => !a.everywhere).map((a) => AGENT_LABEL[a.agent]);
  const left = still.map((a) => AGENT_LABEL[a.agent]);
  return {
    title: `${row.name} is off in ${joined.format(switched)} here.`,
    description: `${joined.format(left)} still ${left.length === 1 ? "uses" : "use"} it in every project${on(host)}. ${RESTART}`,
    still,
  };
}
