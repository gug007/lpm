import { ClaudeSessionChoices } from "../bridge/commands";
import { CLAUDE_ULTRACODE_FLAG, pinLaunchCommand, unpinClaudeLevel } from "./agentLaunchModel";
import { ULTRACODE } from "./agentModelSwitch";

async function choicesOf(projectName: string, sessionId: string) {
  try {
    return await ClaudeSessionChoices(projectName, sessionId);
  } catch {
    return null;
  }
}

/** `cmd` starting Claude on the model, level and Ultracode last set in the
 *  session, for this session only. Claude keeps none of them when it resumes a
 *  conversation. What nobody set there stays as `cmd` has it. */
export async function withClaudeChoices(projectName: string, sessionId: string, cmd: string): Promise<string> {
  const chosen = await choicesOf(projectName, sessionId);
  // "claude resume <id>" takes no option before its first word.
  if (!chosen || /\sresume\s/.test(cmd)) return cmd;
  const { model, effort, ultracode } = chosen;
  let next = ultracode === null ? cmd : cmd.replace(` ${CLAUDE_ULTRACODE_FLAG}`, "");
  // Claude reads one --settings, and one of the command's own comes first.
  if (ultracode && !/\s--settings\b/.test(next)) next = pinLaunchCommand(next, { model: "", effort: ULTRACODE.value });
  if (effort === "auto") next = unpinClaudeLevel(next);
  return pinLaunchCommand(next, { model: model ?? "", effort: effort === "auto" ? "" : (effort ?? "") });
}
