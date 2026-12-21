import { useEffect, useMemo, useState } from "react";
import {
  ClaudeLimitsAccount,
  CodexLimitsAccount,
  TerminalClaudeAccount,
  TerminalCodexAccount,
} from "../../bridge/commands";
import { peerSlugOf } from "../peer/markers";
import { useAgentLimits } from "./useAgentLimits";
import { limitResetFor, limitsEntryFor, type LimitAgent, type LimitReset } from "../sendLater/limitReset";

// When this terminal's agent can work again, for the "limit resets" pick. Mount
// it only while that pick can be shown: it reads the live limits as it goes.
// The terminal's own account wins: with account switching, the project's next
// session may run elsewhere.
export function useLimitReset(
  projectName: string,
  agent: LimitAgent | null,
  now: number,
  terminalId?: string,
): LimitReset | null {
  const { limits } = useAgentLimits(peerSlugOf(projectName));
  const [account, setAccount] = useState<string | null>(null);

  useEffect(() => {
    if (!agent) return;
    let alive = true;
    const [ofTerminal, ofProject] =
      agent === "claude" ? [TerminalClaudeAccount, ClaudeLimitsAccount] : [TerminalCodexAccount, CodexLimitsAccount];
    const own = terminalId ? ofTerminal(terminalId).catch(() => null) : Promise.resolve(null);
    own
      .then((id) => id || ofProject(projectName))
      .then((id: string | null) => alive && setAccount(id || "default"))
      .catch(() => alive && setAccount("default"));
    return () => {
      alive = false;
    };
  }, [projectName, agent, terminalId]);

  return useMemo(() => {
    if (!agent || account === null) return null;
    return limitResetFor(limitsEntryFor(limits, agent, account), agent, now);
  }, [limits, agent, account, now]);
}
