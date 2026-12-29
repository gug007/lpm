import { useEffect, useState } from "react";
import { statusProvider } from "../agentStatus";
import { MAIN_LOGIN_NAME } from "../claudePoolText";
import { useLimitReset } from "../hooks/useLimitReset";
import { limitAgentFor } from "../sendLater/limitReset";
import { useAgentProblems } from "../store/agentProblems";
import { claudeAccountName } from "../store/claudeAccountName";
import { useTerminalClaudeAccount } from "../store/terminalClaudeAccounts";
import type { ProjectInfo } from "../types";

interface AgentPlanLimitReaderProps {
  project: Pick<ProjectInfo, "name" | "isRemote" | "tabs">;
  statusKey: string;
  terminalId: string;
  said: string;
}

/** For an agent that says its plan ran out where no computer keeps track of it:
 *  which limit that was and when it resets, off its account's usage. */
export function AgentPlanLimitReader({ project, statusKey, terminalId, said }: AgentPlanLimitReaderProps) {
  const [now] = useState(Date.now);
  const agent = limitAgentFor(statusProvider(statusKey), project.isRemote);
  const reset = useLimitReset(project.name, agent, now, terminalId);
  const account = useTerminalClaudeAccount(terminalId);
  // A limit with room left isn't the one that stopped it.
  const known = reset && reset.usedPercent >= 100 ? reset : null;
  const name = agent === "claude" && account ? claudeAccountName(project.name, account) : MAIN_LOGIN_NAME;
  const who = name === MAIN_LOGIN_NAME ? known?.agent : name;
  const headline = known ? `${who} hit its ${known.window} limit` : said;
  const resetsAt = known?.resetsAt ?? 0;

  useEffect(() => {
    const { byTerminal, note } = useAgentProblems.getState();
    if (resetsAt || !byTerminal[terminalId]?.limit) note(terminalId, { limit: { headline, resetsAt } });
  }, [headline, resetsAt, terminalId]);

  return null;
}
