// The files each demo turn edited, under lpm's checkpoint of the turn, as the
// Mac saves the files as each turn starts (agent_checkpoint.rs), so undoing a
// turn knows what goes back.
export interface TurnFiles {
  sessionId: string;
  promptId: string;
  at: number;
  paths: Set<string>;
  undone: boolean;
}

const turns = new Map<string, TurnFiles>();
const terminalSessions = new Map<string, string>();

/** Notes a file the turn of prompt `promptId` edited; the turn's checkpoint. */
export function noteTurnEdit(sessionId: string, promptId: string, at: number, path: string): TurnFiles & { id: string } {
  const id = `cp-${promptId}`;
  let turn = turns.get(id);
  if (!turn) turns.set(id, (turn = { sessionId, promptId, at, paths: new Set(), undone: false }));
  turn.paths.add(path);
  return { ...turn, id };
}

export const turnFiles = (checkpoint: string) => turns.get(checkpoint);

/** The session's turns from `at` on, oldest first. */
export const turnsSince = (sessionId: string, at: number) =>
  [...turns.entries()].filter(([, t]) => t.sessionId === sessionId && t.at >= at).sort(([, a], [, b]) => a.at - b.at);

export function noteTerminalSession(terminalId: string, sessionId: string): void {
  terminalSessions.set(terminalId, sessionId);
}

export const terminalSession = (terminalId: string) => terminalSessions.get(terminalId);

export const terminalOfSession = (sessionId: string) =>
  [...terminalSessions].findLast(([, session]) => session === sessionId)?.[0];
