import { ClaudeConversationUnsaved } from "../bridge/commands";
import { claudeResumeSessionId, parseAgentCommand } from "./agentSession";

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
export async function agentRelaunchCmd(
  projectName: string,
  cmd: string | undefined,
): Promise<string | undefined> {
  const sessionId = claudeResumeSessionId(cmd);
  if (!cmd || !sessionId) return cmd;
  const unsaved = await ClaudeConversationUnsaved(projectName, sessionId).catch(() => false);
  return unsaved ? withoutClaudeResume(cmd) : cmd;
}
