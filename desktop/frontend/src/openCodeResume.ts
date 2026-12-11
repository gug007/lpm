import { parseAgentCommand } from "./agentSession";

const SESSION_FLAGS = ["--session", "-s"];

// The command that brings an OpenCode tab's session back: the one the tab runs
// with its session changed, or the same program, environment kept, on that
// session. Its other options go, as they do for Codex.
export function buildOpenCodeResumeCmd(currentCmd: string | undefined, sessionId: string): string {
  const parsed = parseAgentCommand(currentCmd);
  if (!parsed || parsed.program !== "opencode") return `opencode --session ${sessionId}`;
  const { tokens, programIdx } = parsed;
  const flag = tokens.findIndex((token, i) => i > programIdx && SESSION_FLAGS.includes(token));
  if (flag !== -1 && flag + 1 < tokens.length) {
    return tokens.map((token, i) => (i === flag + 1 ? sessionId : token)).join(" ");
  }
  return [...tokens.slice(0, programIdx + 1), "--session", sessionId].join(" ");
}
