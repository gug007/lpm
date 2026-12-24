import {
  agentProviderOfCommand,
  agentSessionOf,
  buildClaudeResumeCmd,
  type AgentSessionRef,
} from "../../agentSession";
import { buildCodexResumeCmd } from "../../codexResume";
import { buildOpenCodeResumeCmd } from "../../openCodeResume";
import { followsAgentTitle, type TerminalInstance } from "../../paneTree";

function resumeCmdFor(tab: TerminalInstance, { provider, sessionId }: AgentSessionRef): string {
  switch (provider) {
    case "claude":
      return buildClaudeResumeCmd(tab.resumeCmd ?? tab.startCmd ?? tab.launchedCmd, sessionId);
    case "codex":
      return buildCodexResumeCmd(
        agentProviderOfCommand(tab.startCmd) === "codex" ? tab.startCmd : undefined,
        sessionId,
      );
    case "opencode":
      return buildOpenCodeResumeCmd(tab.resumeCmd ?? tab.startCmd, sessionId);
  }
}

// The tab once its agent has said which conversation it runs: Resume and Fork
// reopen that one, and a tab its agent titles lets go of an earlier
// conversation's title.
export function withAgentSession(
  tab: TerminalInstance,
  session: AgentSessionRef,
): TerminalInstance {
  const previous = agentSessionOf(tab);
  const changedSession =
    previous?.provider !== session.provider ||
    previous?.sessionId !== session.sessionId;

  return {
    ...tab,
    agentSession: {
      provider: session.provider,
      sessionId: session.sessionId,
    },
    resumeCmd: resumeCmdFor(tab, session),
    agentEnded: undefined,
    ...(changedSession && followsAgentTitle(tab)
      ? {
          sessionTitle: undefined,
          sessionTitleId: undefined,
          sessionTitleSource: undefined,
        }
      : {}),
  };
}
