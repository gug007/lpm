import { useCallback } from "react";
import { useAgentProblems } from "../store/agentProblems";

/** Says which tabs' agents stopped because their plan ran out. */
export function useAtPlanLimit(): (terminalId: string) => boolean {
  const problems = useAgentProblems((s) => s.byTerminal);
  return useCallback((terminalId) => problems[terminalId]?.limit !== undefined, [problems]);
}
