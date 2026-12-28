// The files each demo turn edited, under lpm's checkpoint of the turn, as the
// Mac saves the files as each turn starts (agent_checkpoint.rs), so undoing a
// turn knows what goes back.
export interface TurnFiles {
  sessionId: string;
  promptId: string;
  at: number;
  /** What the turn did to each file it edited. */
  paths: Map<string, TurnEdit>;
  /** Files undone, by themselves or with the whole turn. */
  takenBack: Set<string>;
  undone: boolean;
}

export interface TurnEdit {
  added: number;
  removed: number;
  created: boolean;
}

const turns = new Map<string, TurnFiles>();
const terminalSessions = new Map<string, string>();

/** The files undoing the turn puts back. */
export const leftIn = (turn: TurnFiles) => [...turn.paths].filter(([path]) => !turn.takenBack.has(path));

/** Notes a file the turn of prompt `promptId` edited; the turn's checkpoint. */
export function noteTurnEdit(
  sessionId: string,
  promptId: string,
  at: number,
  path: string,
  edit: TurnEdit,
): TurnFiles & { id: string } {
  const id = `cp-${promptId}`;
  let turn = turns.get(id);
  if (!turn) turns.set(id, (turn = { sessionId, promptId, at, paths: new Map(), takenBack: new Set(), undone: false }));
  const had = turn.paths.get(path);
  turn.paths.set(path, {
    added: (had?.added ?? 0) + edit.added,
    removed: (had?.removed ?? 0) + edit.removed,
    created: had?.created ?? edit.created,
  });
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
