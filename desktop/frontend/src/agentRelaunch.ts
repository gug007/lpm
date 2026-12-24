import { ClaudeConversationUnsaved, CopyClaudeSessionForFork } from "../bridge/commands";
import { claudeResumeSessionId, parseAgentCommand } from "./agentSession";
import { forkedFromOf } from "./forkSession";

// A Claude launch command without the conversation it resumes: the same
// options, a new conversation.
export function withoutClaudeResume(cmd: string): string {
  const parsed = parseAgentCommand(cmd);
  if (parsed?.program !== "claude") return cmd;
  const { tokens, programIdx } = parsed;
  const flag = tokens.indexOf("--resume", programIdx + 1);
  const at = flag !== -1 ? flag : tokens[programIdx + 1] === "resume" ? programIdx + 1 : -1;
  return at === -1 ? cmd : [...tokens.slice(0, at), ...tokens.slice(at + 2)].join(" ");
}

// The command that brings a tab's agent back. Claude Code saves a conversation
// only once it has taken a message, and resuming one it never saved fails
// ("No conversation found"), leaving the tab at its shell where the next prompt
// runs as a command: that agent starts a new conversation with the same options.
// A fork nobody has written in yet is made again from the same conversation,
// by the `startCmd` its tab opened with.
export async function agentRelaunchCmd(
  projectName: string,
  cmd: string | undefined,
  startCmd?: string,
): Promise<string | undefined> {
  const sessionId = claudeResumeSessionId(cmd);
  if (!cmd || !sessionId) return cmd;
  const unsaved = await ClaudeConversationUnsaved(projectName, sessionId).catch(() => false);
  if (!unsaved) return cmd;
  const forkedFrom = forkedFromOf(startCmd, sessionId);
  // The account the tab reopens on may not be the one holding that conversation.
  const canFork =
    !!forkedFrom &&
    (await CopyClaudeSessionForFork(projectName, projectName, forkedFrom).then(
      () => true,
      () => false,
    ));
  return canFork ? startCmd : withoutClaudeResume(cmd);
}
