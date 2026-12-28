import { ClaudeSessionState } from "../bridge/commands";
import { CLAUDE_ULTRACODE_FLAG, pinLaunchCommand } from "./agentLaunchModel";
import { ULTRACODE } from "./agentModelSwitch";
import { parseAgentCommand } from "./agentSession";
import { claudeModelValue, claudeUltracodeMark } from "./claudeReadback";
import { agentModelEffortAt, agentModelPick } from "./store/agentModelPicks";

/** What a Claude session runs, for bringing it back the same: "" is unknown. */
export interface ClaudeRuns {
  model: string;
  level: string;
  // Undefined without the terminal it ran in, the only place that tells.
  ultracode?: boolean;
}

// `claude --effort` takes neither of these: Ultracode is a setting beside the
// level, and Auto is no level given.
const isLevel = (effort: string) => effort !== "" && effort !== "auto" && !effort.startsWith(ULTRACODE.value);

// lpm stamps what it reads off a pane a moment after the session itself said it.
const PANE_LAG_MS = 5000;

async function stateOf(projectName: string, sessionId: string) {
  try {
    return await ClaudeSessionState(projectName, sessionId);
  } catch {
    return null;
  }
}

/** What a session runs now, by itself and by the terminal it runs in, `screen`
 *  being what that shows. Claude keeps neither the model nor the level when it
 *  resumes a conversation. */
export async function claudeRuns(
  projectName: string,
  sessionId: string,
  terminalId?: string,
  screen = "",
): Promise<ClaudeRuns> {
  const pick = terminalId ? agentModelPick(terminalId) : undefined;
  const pickedAt = terminalId ? agentModelEffortAt(terminalId) : 0;
  const state = await stateOf(projectName, sessionId);
  const picked = pick && isLevel(pick.effort) ? pick.effort : "";
  const said = isLevel(state?.effort ?? "") ? state!.effort : "";
  return {
    // Opus while it plans and Sonnet for the rest is a default of its own, which
    // either of the two would replace.
    model: state?.planModel ? "" : claudeModelValue(state?.model ?? ""),
    level: picked && (!said || pickedAt > (state?.at ?? 0) + PANE_LAG_MS) ? picked : said || picked,
    ultracode: pick && (claudeUltracodeMark(screen) || pick.effort === ULTRACODE.value),
  };
}

// The model a command already asks for, when that is the one it runs: it can be
// a version or a variant of it.
function asksFor(cmd: string, model: string): boolean {
  const tokens = parseAgentCommand(cmd)?.tokens ?? [];
  const at = tokens.findIndex((t) => t === "--model" || t.startsWith("--model="));
  const asked = (tokens[at]?.split("=")[1] ?? tokens[at + 1] ?? "").replace(/["']/g, "");
  return at !== -1 && (asked === "opusplan" || asked.startsWith(model) || claudeModelValue(asked) === model);
}

/** `cmd` starting Claude on what the session ran, for this session only. */
export function withClaudeRuns(cmd: string, { model, level, ultracode }: ClaudeRuns): string {
  // "claude resume <id>" takes no option before its first word.
  if (/\sresume\s/.test(cmd)) return cmd;
  const plain = ultracode === undefined ? cmd : cmd.replace(` ${CLAUDE_ULTRACODE_FLAG}`, "");
  const mode = ultracode ? pinLaunchCommand(plain, { model: "", effort: ULTRACODE.value }) : plain;
  return pinLaunchCommand(mode, { model: model && !asksFor(cmd, model) ? model : "", effort: level });
}
