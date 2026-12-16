import {
  IssueLabels,
  LinearConnect,
  LinearDisconnect,
  LinearStatus,
  ListBranches,
  PeerInvoke,
} from "../../../../bridge/commands";
import type { IssueTracker } from "../../../jobsEvents";

// What an event's pickers offer, asked of the computer the automation runs on:
// `host` is a paired one's slug, undefined for this one. A project's own
// commands find their computer by its name.

export async function branchesOf(root: string): Promise<string[]> {
  const branches: { name: string }[] = await ListBranches(root);
  return [...new Set(branches.map((b) => b.name))];
}

export function labelsOf(
  project: string | undefined,
  tracker: IssueTracker,
  host: string | undefined,
): Promise<string[]> {
  if (!project && host) return PeerInvoke(host, "issue_labels", { project: null, tracker });
  return IssueLabels(project ?? null, tracker);
}

// The Linear key kept on that computer.
export interface LinearCommands {
  status: () => Promise<{ connected: boolean }>;
  connect: (key: string) => Promise<void>;
  disconnect: () => Promise<void>;
}

export function linearOn(host: string | undefined): LinearCommands {
  if (!host) {
    return { status: () => LinearStatus(), connect: (key) => LinearConnect(key), disconnect: () => LinearDisconnect() };
  }
  return {
    status: () => PeerInvoke(host, "linear_status", {}),
    connect: (key) => PeerInvoke(host, "linear_connect", { key }),
    disconnect: () => PeerInvoke(host, "linear_disconnect", {}),
  };
}
