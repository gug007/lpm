import { useEffect } from "react";
import { isAgentSessionProvider, type AgentSessionRef } from "../agentSession";
import { unopenedSession } from "../boardCardSession";
import { limitOfStop } from "../claudeLimitStop";
import { readFailure } from "../conversation/readFailure";
import { useLimitStop } from "../hooks/useLimitStop";
import { isPlanLimitText } from "../limitSwitchOffer";
import { useAgentProblems } from "../store/agentProblems";
import { useTerminalTargets } from "../store/terminalTargets";
import type { ProjectInfo } from "../types";
import { AgentPlanLimitReader } from "./AgentPlanLimitReader";

interface AgentProblemReaderProps {
  project: Pick<ProjectInfo, "name" | "isRemote" | "tabs">;
  statusKey: string;
  terminalId: string;
}

/** Finds out why one agent stopped, for as long as its problem stands: what it
 *  said, read once, and the plan's limit it ran into, if that's what it was. */
export function AgentProblemReader({ project, statusKey, terminalId }: AgentProblemReaderProps) {
  const target = useTerminalTargets((s) => s.byProject[project.name]?.find((t) => t.id === terminalId));
  const session = target ? target.chat : unopenedSession({ project, agent: { key: statusKey, terminalId } });
  // As one string, so a session found again under a new object isn't read again.
  const ref = session && JSON.stringify(session);
  const { stop } = useLimitStop(project.name, terminalId);
  const limit = limitOfStop(stop);
  const text = useAgentProblems((s) => s.byTerminal[terminalId]?.text);

  useEffect(() => {
    const { note } = useAgentProblems.getState();
    const from: AgentSessionRef | null = ref ? JSON.parse(ref) : null;
    if (!from || !isAgentSessionProvider(from.provider)) {
      note(terminalId, { text: null });
      return;
    }
    let wanted = true;
    void readFailure(project.name, from, () => wanted).then((said) => {
      if (wanted) note(terminalId, { text: said });
    });
    return () => {
      wanted = false;
    };
  }, [project.name, ref, terminalId]);

  // Kept once known: the computer forgets a limit as it resets, and by then the
  // agent can go on, which the row still says.
  const { headline, resetsAt } = limit ?? {};
  useEffect(() => {
    if (headline !== undefined && resetsAt !== undefined) {
      useAgentProblems.getState().note(terminalId, { limit: { headline, resetsAt } });
    }
  }, [headline, resetsAt, terminalId]);

  useEffect(() => () => useAgentProblems.getState().drop(terminalId), [terminalId]);

  if (!text || limit || !isPlanLimitText(text)) return null;
  return <AgentPlanLimitReader project={project} statusKey={statusKey} terminalId={terminalId} said={text} />;
}
