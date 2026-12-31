import { ClaudeSessionState } from "../bridge/commands";
import { codexCurrentPick, type ModelPick, type SwitchableCLI } from "./agentModelSwitch";
import type { AgentSessionRef } from "./agentSession";
import { claudeCurrentPick, claudeShownModel, claudeUltracodeMark } from "./claudeReadback";
import { captureInteractivePaneLog } from "./components/InteractivePane";
import { applySessionReading } from "./hooks/useClaudeSessionLevel";
import { agentModelPick, mergeAgentModelPick, setAgentModelName } from "./store/agentModelPicks";

// How far back a readback looks for what the agent runs. Claude's statements of
// its level — the welcome banner, an "/effort" confirmation, the chip that
// follows one — all scroll off the viewport; Codex keeps its own status line
// live, so for it the viewport alone would do.
const READBACK_LINES = 200;

/** Re-reads off the pane what its agent runs now, and hands the reading back. */
export function readPaneModel(terminalId: string, cli: SwitchableCLI): ModelPick {
  const recent = captureInteractivePaneLog(terminalId, READBACK_LINES);
  const shown = cli === "claude" ? claudeShownModel(recent) : null;
  const now =
    cli === "codex"
      ? codexCurrentPick(recent)
      : claudeCurrentPick(recent, captureInteractivePaneLog(terminalId, 0), shown);
  if (now) mergeAgentModelPick(terminalId, now);
  if (shown) setAgentModelName(terminalId, shown.model, shown.name);
  return agentModelPick(terminalId);
}

/** The same with what a Claude session last said of itself, for a tab whose
 *  composer isn't up to follow it. */
export async function readAgentModel(
  projectName: string,
  terminalId: string,
  cli: SwitchableCLI,
  session: AgentSessionRef | null,
): Promise<ModelPick> {
  if (cli === "claude" && session?.provider === "claude") {
    const state = await ClaudeSessionState(projectName, session.sessionId).catch(() => null);
    if (state) {
      applySessionReading(terminalId, state, () => claudeUltracodeMark(captureInteractivePaneLog(terminalId, 0)));
    }
  }
  return readPaneModel(terminalId, cli);
}
