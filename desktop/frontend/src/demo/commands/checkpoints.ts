import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { setCheckpoint } from "../agents/transcript";
import { terminalSession, turnFiles, turnsSince } from "../agents/turnFiles";
import type { SeedChange } from "../seed/types";
import { project, type Project } from "./state";

// Undoing an agent's turn in the demo: the files it edited go back to how the
// project's last commit has them, as the Mac puts back what it saved as the
// turn started, and the toast's Undo brings them back.
const GONE = "lpm no longer keeps the files from before this turn.";

interface Taken {
  checkpoints: string[];
  changes: SeedChange[];
}

const taken = new Map<string, Taken>();
let undos = 0;

const str = (value: unknown) => (typeof value === "string" ? value : "");

function owner(name: string): Project {
  const p = project(name);
  if (!p) throw new Error("project not found");
  return p;
}

function takeBack(p: Project, paths: Set<string>): SeedChange[] {
  const gone = p.git.changes.filter((c) => paths.has(c.path));
  p.git.changes = p.git.changes.filter((c) => !paths.has(c.path));
  for (const c of gone) {
    if (c.status === "added") delete p.files[c.path];
    else p.files[c.path] = c.original;
  }
  return gone;
}

function putBack(p: Project, changes: SeedChange[]): void {
  for (const c of changes) {
    p.git.changes = [...p.git.changes.filter((now) => now.path !== c.path), c];
    if (c.status === "deleted") delete p.files[c.path];
    else p.files[c.path] = c.modified;
  }
}

function marked(checkpoints: string[], undone: boolean): void {
  for (const id of checkpoints) {
    const turn = turnFiles(id);
    if (!turn) continue;
    turn.undone = undone;
    setCheckpoint(turn.sessionId, turn.promptId, undone ? undefined : id);
  }
}

export const checkpointCommands: CommandMap = {
  agent_checkpoints: (args) => {
    const sessionId = terminalSession(str(args.terminalId));
    if (!sessionId) return [];
    return turnsSince(sessionId, 0)
      .filter(([, turn]) => !turn.undone)
      .map(([id, turn]) => ({ id, at: turn.at, files: turn.paths.size }))
      .reverse();
  },
  agent_checkpoint_plan: (args) => {
    const turn = turnFiles(str(args.checkpoint));
    if (!turn) throw new Error(GONE);
    return { files: turn.paths.size, applies: true, later: 0, headMoved: false, others: false, covered: true };
  },
  agent_checkpoint_restore: (args) => {
    const id = str(args.checkpoint);
    const p = owner(str(args.projectName));
    const undo = taken.get(id);
    if (undo) {
      taken.delete(id);
      putBack(p, undo.changes);
      marked(undo.checkpoints, false);
      emitEvent("git-changed", { path: p.root, files: null });
      return {};
    }
    const turn = turnFiles(id);
    if (!turn) throw new Error(GONE);
    const checkpoints = args.whole ? turnsSince(turn.sessionId, turn.at).map(([at]) => at) : [id];
    const paths = new Set(checkpoints.flatMap((at) => [...(turnFiles(at)?.paths ?? [])]));
    const changes = takeBack(p, paths);
    marked(checkpoints, true);
    emitEvent("git-changed", { path: p.root, files: null });
    const saved = `demo-undo-${++undos}`;
    taken.set(saved, { checkpoints, changes });
    return { undo: saved };
  },
};
