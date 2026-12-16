interface Asked {
  id: string;
  machine: string;
  agent: string;
  project: string;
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

// Who asks, as the request's tab named it, said mid-sentence. A tab with no
// agent in it is "a command" asking to copy, but "a program" asking to run one.
export function askerLabel(req: { agent: string; project: string; kind?: AgentFilesRequest["kind"] }): string {
  if (req.agent && req.project) return `${req.agent} in ${req.project}`;
  if (req.agent) return req.agent;
  if (req.project) return `${req.kind === "run" ? "a program" : "a command"} in ${req.project}`;
  return `a program outside lpm's terminals`;
}
