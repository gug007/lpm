import { count } from "../count";

interface Asked {
  id: string;
  machine: string;
  agent: string;
  project: string;
  // The tab that asks, when lpm could tell.
  pane: string;
  tabGrant: boolean;
}

// A copy an agent asked for with `lpm cp`, waiting for a yes (agentapprove.rs).
export interface AgentCopyRequest extends Asked {
  kind: "copy";
  pulling: boolean;
  from: string;
  to: string;
  files: number;
  bytes: number;
  sensitive: string[];
  replaces: boolean;
}

// A command an agent asked to run with `lpm exec --on`, and the folder it
// starts in (`Studio:~/app`).
export interface AgentRunRequest extends Asked {
  kind: "run";
  command: string;
  cwd: string;
  // With `--with-changes`: the folder here whose code goes along, and the paths
  // in it the results are copied back to.
  code?: string;
  brings?: string[];
  // The project's setup script, which may run there first.
  setup?: string;
  // How many times it runs, once for each part of `--parts`.
  parts?: number;
  // A yes for every agent in the project may be offered.
  projectGrant?: boolean;
}

export type AgentFilesRequest = AgentCopyRequest | AgentRunRequest;

// One nobody answered in time (agentmissed.rs).
export type MissedAgentRequest = AgentFilesRequest & { minutes: number };

// Who asks, as the request's tab named it, said mid-sentence. A tab with no
// agent in it is "a command" asking to copy, but "a program" asking to run one.
export function askerLabel(req: { agent: string; project: string; kind?: AgentFilesRequest["kind"] }): string {
  if (req.agent && req.project) return `${req.agent} in ${req.project}`;
  if (req.agent) return req.agent;
  if (req.project) return `${req.kind === "run" ? "a program" : "a command"} in ${req.project}`;
  return `a program outside lpm's terminals`;
}

const MAX_COMMAND = 120;

// A command on one line, short enough for a notice.
function shortCommand(command: string): string {
  const line = command.trim().replace(/\s+/g, " ");
  return line.length > MAX_COMMAND ? `${line.slice(0, MAX_COMMAND - 1).trimEnd()}…` : line;
}

// What to say of a request that ran out, asked from `project` as the sidebar
// names it.
export function missedRequestWords(missed: MissedAgentRequest, project: string): { title: string; description: string } {
  const { machine, minutes } = missed;
  let wanted: string;
  if (missed.kind === "run") {
    wanted = `run “${shortCommand(missed.command)}” on ${machine}`;
  } else {
    const files = count(missed.files, "file", "files");
    wanted = `copy ${files} ${missed.pulling ? "from" : "to"} ${machine}`;
  }
  return {
    title: `No one answered ${askerLabel({ ...missed, project })}`,
    description: `It stopped waiting to ${wanted} after ${count(minutes, "minute", "minutes")}.`,
  };
}
