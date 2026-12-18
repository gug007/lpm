import { pinLaunchCommand } from "../agentLaunchModel";
import type { AICLI } from "../types";

/** The agent's launch command, its model pinned for this run only. Claude's
 *  session id is chosen here, so its chat can be read from the first answer. */
export function supportLaunchCommand(cli: AICLI, model: string, sessionId: string | null): string {
  const base = cli === "claude" && sessionId ? `claude --session-id ${sessionId}` : cli;
  return pinLaunchCommand(base, { model, effort: "" });
}
