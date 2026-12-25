import { statusProvider } from "./agentStatus";
import { tabHomeName } from "./components/ProjectNameDisplay";
import { isPeerName } from "./peer/markers";
import { revealTerminal } from "./revealTerminal";
import { projectAgentRows } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { isSupportTerminal } from "./support/supportChatStore";
import { GLOBAL_TERMINALS_KEY } from "./terminals";
import type { ProjectInfo, StatusEntry } from "./types";

/** An agent stopped on a question, which holds up a quit that waits for it. */
export interface AskingAgent {
  project: string;
  /** Where it runs, by the name the sidebar gives it. */
  place: string;
  /** "Codex", or null for one lpm doesn't know by name. */
  name: string | null;
  terminalId: string | null;
  since: number;
}

/** This computer's agents that wait for an answer, the longest wait first. A
 *  paired computer's agents carry on there and never hold up quitting here. */
export function askingAgents(
  projects: ProjectInfo[],
  terminalEntries: StatusEntry[],
  now = Date.now(),
): AskingAgent[] {
  const here = projects.filter((project) => !isPeerName(project.name));
  return [{ name: GLOBAL_TERMINALS_KEY, statusEntries: terminalEntries }, ...here]
    .flatMap((project) =>
      projectAgentRows(project, now)
        .filter((row) => row.state === "needs-you")
        .map((row) => ({
          project: project.name,
          place: isSupportTerminal(row.terminalId) ? "lpm support" : tabHomeName(project.name, projects),
          name: statusProvider(row.key) === "unknown" ? null : row.provider,
          terminalId: row.terminalId,
          since: row.since ?? now,
        })),
    )
    .sort((a, b) => a.since - b.since);
}

/** "Codex in ml-pipeline is waiting for your answer." */
export function askingText(agents: AskingAgent[]): string | undefined {
  if (agents.length === 0) return undefined;
  if (agents.length > 1) return `${agents.length} agents are waiting for your answers.`;
  const [{ name, place }] = agents;
  return `${name ?? "An agent"} in ${place} is waiting for your answer.`;
}

export function answerLabel({ name }: AskingAgent): string {
  return name ? `Answer ${name}` : "Answer it";
}

/** Puts the agent's question on screen: its tab, in whichever window its project
 *  opens in, or the project alone when it never said which tab it is in. */
export async function openAsking({ project, terminalId }: AskingAgent): Promise<void> {
  if (terminalId) return void (await revealTerminal(project, terminalId));
  const app = useAppStore.getState();
  if (project === GLOBAL_TERMINALS_KEY) app.setView("terminals");
  else if (!app.detached.has(project) || !(await app.focusDetachedProject(project))) app.selectProject(project);
}
