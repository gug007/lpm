import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { setCheckpoint } from "../agents/transcript";
import { leftIn, terminalSession, turnFiles, turnsSince } from "../agents/turnFiles";
import type { SeedChange } from "../seed/types";
import { project, type Project } from "./state";

// Undoing an agent's turn in the demo: the files it edited go back to how the
// project's last commit has them, as the Mac puts back what it saved as the
// turn started, and the toast's Undo brings them back.
const GONE = "lpm no longer keeps the files from before this turn.";

const NAMED = 6;

interface Taken {
  checkpoints: string[];
  /** The one file undone. */
  path?: string;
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

function plan(id: string, only?: string) {
  const turn = turnFiles(id);
  if (!turn) throw new Error(GONE);
  const files = leftIn(turn).filter(([path]) => !only || path === only);
  const list = files.slice(0, NAMED).map(([path, { added, removed, created }]) => ({
    path,
    added,
    removed,
    ...(created && { created }),
  }));
  return { files: files.length, list, applies: true, later: 0, headMoved: false, others: false, covered: true };
}

function save(p: Project, done: Taken): { undo: string } {
  emitEvent("git-changed", { path: p.root, files: null });
  const saved = `demo-undo-${++undos}`;
  taken.set(saved, done);
  return { undo: saved };
}

function markFile(checkpoint: string, path: string, undone: boolean): void {
  const turn = turnFiles(checkpoint);
  if (!turn) return;
  if (undone) turn.takenBack.add(path);
  else turn.takenBack.delete(path);
  marked([checkpoint], leftIn(turn).length === 0);
}

export const checkpointCommands: CommandMap = {
  agent_checkpoints: (args) => {
    const sessionId = terminalSession(str(args.terminalId));
    if (!sessionId) return [];
    return turnsSince(sessionId, 0)
      .filter(([, turn]) => !turn.undone)
      .map(([id, turn]) => ({ id, at: turn.at, files: leftIn(turn).length }))
      .reverse();
  },
  agent_checkpoint_plan: (args) => plan(str(args.checkpoint)),
  agent_checkpoint_file_plan: (args) => plan(str(args.checkpoint), str(args.path)),
  agent_checkpoint_file_restore: (args) => {
    const id = str(args.checkpoint);
    const path = str(args.path);
    const p = owner(str(args.projectName));
    if (!turnFiles(id)) throw new Error(GONE);
    const changes = takeBack(p, new Set([path]));
    markFile(id, path, true);
    return save(p, { checkpoints: [id], path, changes });
  },
  agent_checkpoint_restore: (args) => {
    const id = str(args.checkpoint);
    const p = owner(str(args.projectName));
    const undo = taken.get(id);
    if (undo) {
      taken.delete(id);
      putBack(p, undo.changes);
      if (undo.path) markFile(undo.checkpoints[0], undo.path, false);
      else marked(undo.checkpoints, false);
      emitEvent("git-changed", { path: p.root, files: null });
      return {};
    }
    const turn = turnFiles(id);
    if (!turn) throw new Error(GONE);
    const checkpoints = args.whole ? turnsSince(turn.sessionId, turn.at).map(([at]) => at) : [id];
    const paths = new Set(
      checkpoints.flatMap((at) => {
        const undoing = turnFiles(at);
        return undoing ? leftIn(undoing).map(([path]) => path) : [];
      }),
    );
    const changes = takeBack(p, paths);
    marked(checkpoints, true);
    return save(p, { checkpoints, changes });
  },
};
