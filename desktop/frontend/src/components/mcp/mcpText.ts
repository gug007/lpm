import { AGENT_LABEL, everywhereAgents, type McpAgent, type McpProblem, type McpServerRow, type McpSource } from "../../mcpServers";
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

export const joined = new Intl.ListFormat("en", { type: "conjunction" });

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

// The row's few words for a program that isn't there: by its own name, without its folder.
export const notFound = (program: string) => `${program.split(/[\\/]/).pop() || program} not found`;

// Why no agent uses a server, for the top of its page.
export function blockedText(problem: McpProblem, runsCommand: boolean, host: string | null): string {
  if (problem.program) {
    const where = host ?? "this computer";
    return /[\\/]/.test(problem.program)
      ? `${problem.program} isn't on ${where}, so no agent can start this server. Check the command below.`
      : `${problem.program} isn't installed on ${where}, so no agent can start this server. Install it, or change the command below.`;
  }
  if (problem.kind === "trust") return "Codex doesn't use it until you trust this folder. Open Codex here and say yes when it asks.";
  if (problem.turnedDown) return "It was turned down in Claude Code, so Claude Code doesn't start it in this project.";
  const check = runsCommand ? "command" : "address";
  return `It came with the project, so Claude Code doesn't start it until you allow it. Check the ${check} below first.`;
}

export interface RestartOffer {
  text: string;
  label: string;
}

// What the agents running a server need before a change to it reaches them, and
// the button for that. None running, nothing to say.
export function restartOffer(agents: { agent: McpAgent; midTurn: boolean }[], uses: boolean): RestartOffer | null {
  if (agents.length === 0) return null;
  const busy = agents.filter((a) => a.midTurn).length;
  if (agents.length === 1) {
    const who = AGENT_LABEL[agents[0].agent];
    const until = uses ? `${who} uses it once it restarts.` : `${who} runs it until it restarts.`;
    return {
      text: busy ? `${until} It's working now, so it restarts when it finishes.` : until,
      label: `Restart ${who}`,
    };
  }
  const who = `${agents.length} agents`;
  const until = uses ? `${who} use it once they restart.` : `${who} run it until they restart.`;
  const wait =
    busy === 0
      ? ""
      : busy === agents.length
        ? " They're working now, so each restarts when it finishes."
        : busy === 1
          ? " One is working and restarts when it finishes."
          : ` ${busy} are working and restart when they finish.`;
  return { text: until + wait, label: `Restart ${who}` };
}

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
    return { title: `${row.name} is ${turnedOn ? "on" : "off"} ${where}.`, still };
  }
  const switched = row.agents.filter((a) => !a.everywhere).map((a) => AGENT_LABEL[a.agent]);
  const left = still.map((a) => AGENT_LABEL[a.agent]);
  return {
    title: `${row.name} is off in ${joined.format(switched)} here.`,
    description: `${joined.format(left)} still ${left.length === 1 ? "uses" : "use"} it in every project${on(host)}.`,
    still,
  };
}
