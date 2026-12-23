import { parseAgentCommand } from "./agentSession";

// Build the `codex resume <sessionId>` command for a Codex tab once its real
// session id arrives from the SessionStart hook. Leading `KEY=value` env
// assignments and the program token from the original startCmd are preserved so
// a resume relaunches with the same environment/binary; flags and prompt
// arguments in startCmd are dropped (resume replaces them). Falls back to the
// bare `codex` program when startCmd has no program token.
export function buildCodexResumeCmd(
  startCmd: string | undefined,
  sessionId: string,
): string {
  const parsed = parseAgentCommand(startCmd);
  const launch = parsed ? parsed.tokens.slice(0, parsed.programIdx + 1) : ["codex"];
  return [...launch, "resume", sessionId].join(" ");
}
