import type { AgentState } from "./agentStatus";
import { listPhrase } from "./cronDescribe";
import { span } from "./keepAwake";
import { liveServices } from "./serviceExit";
import { projectAgentRows } from "./sidebarAgents";
import type { ProjectInfo } from "./types";

type Running = Pick<ProjectInfo, "statusEntries" | "running" | "services">;

// What deleting a copy would stop.
export interface CopyActivity {
  agents: { name: string; asking: boolean; minutes: number }[];
  services: string[];
}

const isBusy = (state: AgentState) => state === "working" || state === "needs-you";

export function copyActivity(copy: Running, now: number): CopyActivity | null {
  const busy = projectAgentRows(copy, now).filter((row) => [row.state, ...row.shared].some(isBusy));
  const agents = busy.map((row) => ({
    name: row.provider,
    asking: row.state === "needs-you",
    minutes: row.since === null ? 0 : Math.max(0, Math.floor((now - row.since) / 60_000)),
  }));
  const services = liveServices(copy).map((s) => s.name);
  return agents.length > 0 || services.length > 0 ? { agents, services } : null;
}

const time = (minutes: number) => span(minutes).replaceAll(" ", "\u00a0");

function agentsText(agents: CopyActivity["agents"]): string {
  if (agents.length === 1) {
    const [{ name, asking, minutes }] = agents;
    if (asking) return `${name} ${minutes ? `has waited ${time(minutes)}` : "is waiting"} for your answer here.`;
    return minutes ? `${name} has worked here for ${time(minutes)}.` : `${name} is working here.`;
  }
  const each = agents.map(({ name, asking, minutes }) => {
    if (asking) return `${name} waiting for your answer`;
    return minutes ? `${name} for ${time(minutes)}` : name;
  });
  return `${agents.length} agents are at work here: ${listPhrase(each)}.`;
}

// "Claude Code has worked here for 3 min. Deleting stops it."
export function activityText({ agents, services }: CopyActivity): string {
  const said = agents.length > 0 ? [agentsText(agents)] : [];
  if (services.length > 0) {
    const names = `${services.length === 1 ? "Its service" : "Its services"} ${listPhrase(services)}`;
    said.push(`${names} ${services.length === 1 ? "is" : "are"} running${agents.length > 0 ? " too" : ""}.`);
  }
  said.push(`Deleting stops ${agents.length + services.length === 1 ? "it" : "them"}.`);
  return said.join(" ");
}

// The label on a copy's row where several are deleted.
export function agentPill({ agents }: CopyActivity): string | null {
  if (agents.length === 0) return null;
  return agents.some((agent) => !agent.asking) ? "agent working" : "agent needs you";
}
