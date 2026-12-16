import { PeerAgentFilesSet, PeerHostSetAgentFiles } from "../../bridge/commands";
import { MACHINE as M } from "../machineWords";
import type { AgentFilesAccess, AgentFilesScope, PeerClient, PeerHostDevice } from "./usePeerState";

// What agents may do across two computers, as the one switch shows it: copying
// both ways with the home folder open, and running commands.
type AccessLevel = "all" | "some" | "none";

// `there` is what this computer's agents may do on the other, `here` what the
// other's may do on this one. Null when that way isn't set up or can't be
// changed now. Each computer keeps and enforces what may happen on it.
interface AgentWays {
  there: AccessLevel | null;
  here: AccessLevel | null;
}

type Policy = Pick<PeerClient, "agentFiles" | "agentScope" | "agentRun">;

function policyLevel({ agentFiles, agentScope, agentRun }: Policy): AccessLevel {
  const copies = agentFiles === "read" || agentFiles === "write";
  if (!copies && !agentRun) return "none";
  return agentFiles === "write" && agentScope === "home" && agentRun ? "all" : "some";
}

function takesAgents(peer: PeerClient): boolean {
  return peer.connected && !!peer.supportsAgentFiles && !!peer.supportsAgentExec;
}

export function agentWays(peer: PeerClient | null, device: PeerHostDevice | null, hostEnabled: boolean): AgentWays {
  return {
    there: peer && takesAgents(peer) ? policyLevel(peer) : null,
    here: device && hostEnabled ? policyLevel(device) : null,
  };
}

export function agentsLevel({ there, here }: AgentWays): AccessLevel | null {
  const set = [there, here].filter((l) => l !== null);
  if (set.length === 0) return null;
  return set.every((l) => l === set[0]) ? set[0] : "some";
}

// What the switch means as it stands, or why neither way can be changed now.
export function agentsSummary(ways: AgentWays, peer: PeerClient | null, name: string, noun: string): string {
  switch (agentsLevel(ways)) {
    case null:
      if (peer?.connected) return `Needs a newer lpm on ${name}.`;
      return peer ? `You can change this once ${name} is connected.` : `Turn on Allow control of ${M.thisMachine} first.`;
    case "all":
      if (ways.there && ways.here) return "They can copy files and run commands on either one. lpm asks you first.";
      return ways.there
        ? `Agents here can copy files and run commands on ${name}. lpm asks you first.`
        : `Agents on ${name} can copy files and run commands here. lpm asks there first.`;
    case "some":
      return "Only part of this is on.";
    case "none":
      return `Off. Agents stay on the ${noun} you started them on.`;
  }
}

// Sets every way that can be changed now, even when one of them fails: turning
// this computer's own half off must not depend on reaching the other.
export async function setAgentAccess(
  ways: AgentWays,
  peer: PeerClient | null,
  device: PeerHostDevice | null,
  on: boolean,
): Promise<void> {
  const files: AgentFilesAccess = on ? "write" : "off";
  const scope: AgentFilesScope | undefined = on ? "home" : undefined;
  const saved = await Promise.allSettled([
    ways.here && device && PeerHostSetAgentFiles(device.id, files, scope, on),
    ways.there && peer && PeerAgentFilesSet(peer.slug, files, scope, on),
  ]);
  const failed = saved.find((s) => s.status === "rejected");
  if (failed) throw failed.reason;
}
