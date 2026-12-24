import { claudeOptionsToKeep } from "./claudeOptions";
import { commandWords } from "./commandWords";
import type { TerminalInstance } from "./paneTree";
import { commandName } from "./path";

const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const SESSION_ID = /^[A-Za-z0-9_-]{1,128}$/;

// The agents that report the conversation a live tab runs, whose transcripts
// lpm reads.
const SESSION_PROVIDERS = ["claude", "codex", "opencode"] as const;

export type AgentSessionProvider = (typeof SESSION_PROVIDERS)[number];

export function isAgentSessionProvider(value: unknown): value is AgentSessionProvider {
  return SESSION_PROVIDERS.some((provider) => provider === value);
}

export interface AgentSessionRef {
  provider: AgentSessionProvider;
  sessionId: string;
  /** A Claude fork that saved nothing yet: the session it branched from. */
  forkedFrom?: string;
  /** The call that sent off a subagent: its own conversation, in place of the session's. */
  agent?: string;
}

// Every agent whose past conversations Resume session lists. Gemini's and
// Cursor's are only known by the command a tab resumed one with.
export type ResumableProvider = AgentSessionProvider | "gemini" | "cursor";

export const RESUMABLE_PROVIDERS: readonly ResumableProvider[] = [
  "claude",
  "codex",
  "gemini",
  "opencode",
  "cursor",
];

export interface ResumableRef {
  provider: ResumableProvider;
  sessionId: string;
}

export function isResumableProvider(value: string): value is ResumableProvider {
  return (RESUMABLE_PROVIDERS as readonly string[]).includes(value);
}

export interface ParsedAgentCommand {
  tokens: string[];
  programIdx: number;
  program: string;
}

export function isValidAgentSessionId(sessionId: string): boolean {
  return SESSION_ID.test(sessionId);
}

// Leading `FOO=bar` assignments are part of the launch command, so the program
// is the first token that isn't one.
export function parseAgentCommand(
  command: string | undefined,
): ParsedAgentCommand | null {
  const tokens = commandWords(command);
  const programIdx = tokens.findIndex((token) => !ENV_ASSIGNMENT.test(token));
  if (programIdx === -1) return null;
  return {
    tokens,
    programIdx,
    program: commandName(tokens[programIdx]),
  };
}

export function agentProviderOfCommand(
  command: string | undefined,
): "claude" | "codex" | null {
  const program = parseAgentCommand(command)?.program;
  return program === "claude" || program === "codex" ? program : null;
}

function validRef<P extends ResumableProvider>(provider: P, sessionId: string | undefined) {
  return sessionId && isValidAgentSessionId(sessionId)
    ? { provider, sessionId }
    : null;
}

// The conversation a command continues, for Claude and Codex, whose transcripts
// are read whatever wrote them. OpenCode takes the same command in version 1,
// whose sessions lpm can't read, so a tab of its is known by its live report.
export function agentSessionRefOf(
  resumeCmd: string | undefined,
): AgentSessionRef | null {
  const parsed = parseAgentCommand(resumeCmd);
  return parsed ? claudeOrCodexRef(parsed) : null;
}

function claudeOrCodexRef({ tokens, programIdx, program }: ParsedAgentCommand): AgentSessionRef | null {
  if (program === "codex" && tokens[programIdx + 1] === "resume") {
    return validRef("codex", tokens[programIdx + 2]);
  }
  if (program !== "claude") return null;

  const resumeFlagIdx = tokens.indexOf("--resume", programIdx + 1);
  if (resumeFlagIdx !== -1) {
    return validRef("claude", tokens[resumeFlagIdx + 1]);
  }
  if (tokens[programIdx + 1] === "resume") {
    return validRef("claude", tokens[programIdx + 2]);
  }
  return null;
}

// The value a flag carries, as `--flag value` or `--flag=value`.
function flagValue(tokens: string[], from: number, names: string[]): string | undefined {
  for (let i = from; i < tokens.length; i++) {
    if (names.includes(tokens[i])) return tokens[i + 1];
    const eq = tokens[i].indexOf("=");
    if (eq > 0 && names.includes(tokens[i].slice(0, eq))) return tokens[i].slice(eq + 1);
  }
  return undefined;
}

// The conversation a command resumes, for any agent Resume session lists:
// `gemini --resume <id>`, `opencode --session <id>`, `cursor-agent --resume
// <id>`, and Claude's and Codex's own forms. Gemini also takes `latest` or a
// list position, which name no conversation.
export function resumableSessionRefOf(resumeCmd: string | undefined): ResumableRef | null {
  const parsed = parseAgentCommand(resumeCmd);
  if (!parsed) return null;
  const ref = claudeOrCodexRef(parsed);
  if (ref) return ref;
  const { tokens, programIdx, program } = parsed;
  const from = programIdx + 1;
  if (program === "gemini") {
    const id = flagValue(tokens, from, ["--resume", "-r"]);
    return id === "latest" || /^\d+$/.test(id ?? "") ? null : validRef("gemini", id);
  }
  if (program === "opencode") return validRef("opencode", flagValue(tokens, from, ["--session", "-s"]));
  if (program === "cursor-agent" || program === "agent") {
    return validRef("cursor", flagValue(tokens, from, ["--resume"]));
  }
  return null;
}

// The conversation a tab holds, for Resume session's "already open" check.
export function resumableSessionOf(tab: TerminalInstance): ResumableRef | null {
  return agentSessionOf(tab) ?? resumableSessionRefOf(tab.resumeCmd);
}

// The Claude conversation a launch command continues, if any. A terminal
// started for it runs on the account that holds that conversation. A fork is a
// new session, so it follows the project's own account choice instead.
export function claudeResumeSessionId(command: string | undefined): string | undefined {
  if (parseAgentCommand(command)?.tokens.includes("--fork-session")) return undefined;
  const ref = agentSessionRefOf(command);
  return ref?.provider === "claude" ? ref.sessionId : undefined;
}

// The Codex conversation a command carries on, or forks: a fork reads the
// original where it is, so it has to start on the account holding it.
export function codexSourceSessionId(command: string | undefined): string | undefined {
  const parsed = parseAgentCommand(command);
  if (parsed?.program !== "codex") return undefined;
  const { tokens, programIdx } = parsed;
  if (tokens[programIdx + 1] !== "resume" && tokens[programIdx + 1] !== "fork") return undefined;
  const sessionId = tokens[programIdx + 2];
  return sessionId?.startsWith("-") ? undefined : validRef("codex", sessionId)?.sessionId;
}

// The conversation that decides which account a terminal started for `command`
// runs on. Undefined leaves it to the project's own choice.
export function accountSessionId(command: string | undefined): string | undefined {
  return claudeResumeSessionId(command) ?? codexSourceSessionId(command);
}

// Which agent conversation a tab belongs to: the live id its SessionStart hook
// reported, falling back to the resume command until that first event lands.
export function agentSessionOf(tab: TerminalInstance): AgentSessionRef | null {
  return tab.agentSession ?? agentSessionRefOf(tab.resumeCmd);
}

export function buildClaudeResumeCmd(
  currentCmd: string | undefined,
  sessionId: string,
): string {
  const parsed = parseAgentCommand(currentCmd);
  if (!parsed || parsed.program !== "claude") {
    return `claude --resume ${sessionId}`;
  }
  const { tokens, programIdx } = parsed;

  const resumeFlagIdx = tokens.indexOf("--resume", programIdx + 1);
  if (resumeFlagIdx !== -1 && resumeFlagIdx + 1 < tokens.length) {
    const updated = [...tokens];
    updated[resumeFlagIdx + 1] = sessionId;
    return updated.join(" ");
  }
  if (tokens[programIdx + 1] === "resume" && programIdx + 2 < tokens.length) {
    const updated = [...tokens];
    updated[programIdx + 2] = sessionId;
    return updated.join(" ");
  }

  return [
    ...tokens.slice(0, programIdx + 1),
    "--resume",
    sessionId,
    ...claudeOptionsToKeep(tokens.slice(programIdx + 1)),
  ].join(" ");
}
