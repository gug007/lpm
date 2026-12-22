// Build the launch command that forks a live agent session into a new
// terminal, continuing the conversation without touching the original.
// Claude: `--fork-session` branches the transcript into a new session whose id
// we pre-mint via `--session-id`, so the forked tab gets a working resumeCmd
// immediately. Codex: `codex fork <id>` copies the rollout into a new session
// (`codex resume` would double-write the live rollout); the fork's real id
// arrives later through the SessionStart hook -> `agent-session` event, the
// same after-the-fact upgrade a normal Codex launch uses.
import { buildClaudeResumeCmd } from "./agentSession";
import { commandWords } from "./commandWords";
import { commandName } from "./path";

const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;

export interface ForkLaunch {
  cmd: string;
  // Claude: what starts the fork over while it has saved nothing — the same
  // fork under its own id, never the session it branched from.
  startCmd?: string;
  resumeCmd?: string;
}

function parse(resumeCmd: string | undefined) {
  const tokens = commandWords(resumeCmd);
  const progIdx = tokens.findIndex((t) => !ENV_ASSIGNMENT.test(t));
  if (progIdx === -1) return null;
  const prog = commandName(tokens[progIdx]);
  return { tokens, progIdx, prog };
}

export function canForkSession(resumeCmd: string | undefined): boolean {
  const parsed = parse(resumeCmd);
  if (!parsed) return false;
  const { tokens, progIdx, prog } = parsed;
  if (prog === "claude") {
    const resumeIdx = tokens.indexOf("--resume");
    return resumeIdx > progIdx && resumeIdx + 1 < tokens.length;
  }
  return (
    prog === "codex" &&
    tokens[progIdx + 1] === "resume" &&
    progIdx + 2 < tokens.length
  );
}

// The session id a Claude tab would resume — the transcript that must be
// copied into a duplicate before the fork can run there. Null for Codex
// (rollouts are stored globally, not per-directory) and unforkable commands.
export function claudeSessionIdOf(resumeCmd: string | undefined): string | null {
  if (!canForkSession(resumeCmd)) return null;
  const { tokens, prog } = parse(resumeCmd)!;
  if (prog !== "claude") return null;
  return tokens[tokens.indexOf("--resume") + 1];
}

// The Claude session a fork launch branches from, or null for anything else.
export function forkedSessionOf(cmd: string | undefined): string | null {
  if (!parse(cmd)?.tokens.includes("--fork-session")) return null;
  return claudeSessionIdOf(cmd);
}

// The session a Claude fork tab branched from, while `sessionId` is still the
// fork its `startCmd` launched. Claude saves a fork only once it's sent a
// prompt; until then its conversation is the one it branched from.
export function forkedFromOf(
  startCmd: string | undefined,
  sessionId: string | undefined,
): string | undefined {
  const from = forkedSessionOf(startCmd);
  if (!from || !sessionId || from === sessionId) return undefined;
  const tokens = parse(startCmd)!.tokens;
  const at = tokens.indexOf("--session-id");
  return at !== -1 && tokens[at + 1] === sessionId ? from : undefined;
}

// `written`: a Claude fork from one message, whose transcript lpm has already
// written as that session, so it resumes like any saved one.
export function buildForkLaunch(resumeCmd: string, written?: string): ForkLaunch | null {
  if (!canForkSession(resumeCmd)) return null;
  const { tokens, progIdx, prog } = parse(resumeCmd)!;
  if (prog === "claude") {
    const newId = written ?? crypto.randomUUID();
    const forkedResume = buildClaudeResumeCmd(resumeCmd, newId);
    const cmd = written ? forkedResume : [...tokens, "--fork-session", "--session-id", newId].join(" ");
    return { cmd, startCmd: cmd, resumeCmd: forkedResume };
  }
  const forked = [...tokens];
  forked[progIdx + 1] = "fork";
  return { cmd: forked.join(" ") };
}
