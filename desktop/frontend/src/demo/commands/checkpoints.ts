import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { setCheckpoint } from "../agents/transcript";
import { leftIn, terminalSession, turnFiles, turnsSince, type TurnEdit } from "../agents/turnFiles";
import type { SeedChange } from "../seed/types";
import { project, type Project } from "./state";

// Undoing an agent's turn in the demo: the files it edited go back to how the
// project's last commit has them, as the Mac puts back what it saved as the
// turn started, and the toast's Undo brings them back.
const GONE = "lpm no longer keeps the files from before this turn.";
const ALREADY = "This turn's files are already back to how they were before it.";
const FILE_ALREADY = "This file is already back to how it was before this turn.";

const NAMED = 6;

/** A file that went back, and the turn it was of. */
interface WentBack {
  checkpoint: string;
  path: string;
}

interface Taken {
  files: WentBack[];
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

function mark(files: WentBack[], undone: boolean): void {
  for (const { checkpoint, path } of files) {
    const back = turnFiles(checkpoint)?.takenBack;
    if (undone) back?.add(path);
    else back?.delete(path);
  }
  for (const id of new Set(files.map((file) => file.checkpoint))) {
    const turn = turnFiles(id);
    if (!turn) continue;
    turn.undone = leftIn(turn).length === 0;
    setCheckpoint(turn.sessionId, turn.promptId, turn.undone ? undefined : id);
  }
}

/** What undoing turn `id` puts back or, `since`, rewinding its chat to before it. */
function reach(id: string, since = false): (WentBack & TurnEdit)[] {
  const turn = turnFiles(id);
  if (!turn) throw new Error(GONE);
  const turns = since ? turnsSince(turn.sessionId, turn.at) : [[id, turn] as const];
  const files = turns.flatMap(([checkpoint, own]) => leftIn(own).map(([path, edit]) => ({ checkpoint, path, ...edit })));
  if (files.length === 0 && !since) throw new Error(ALREADY);
  return files;
}

function plan(files: (WentBack & TurnEdit)[], since = false) {
  const list = new Map<string, { path: string; added: number; removed: number; created?: true }>();
  for (const { path, added, removed, created } of files) {
    const had = list.get(path);
    if (had) Object.assign(had, { added: had.added + added, removed: had.removed + removed });
    else list.set(path, { path, added, removed, ...(created && { created }) });
  }
  return {
    files: list.size,
    list: [...list.values()].slice(0, NAMED),
    applies: true,
    later: 0,
    headMoved: false,
    others: false,
    covered: true,
    ...(since && { since }),
  };
}

function oneFile(id: string, path: string) {
  const files = turnFiles(id)?.undone ? [] : reach(id).filter((file) => file.path === path);
  if (files.length === 0) throw new Error(FILE_ALREADY);
  return files;
}

function undo(p: Project, files: WentBack[]): { undo?: string } {
  if (files.length === 0) return {};
  const changes = takeBack(p, new Set(files.map((file) => file.path)));
  mark(files, true);
  emitEvent("git-changed", { path: p.root, files: null });
  const saved = `demo-undo-${++undos}`;
  taken.set(saved, { files, changes });
  return { undo: saved };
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
  agent_checkpoint_plan: (args) => {
    const since = args.since === true;
    return plan(reach(str(args.checkpoint), since), since);
  },
  agent_checkpoint_file_plan: (args) => plan(oneFile(str(args.checkpoint), str(args.path))),
  agent_checkpoint_file_restore: (args) => undo(owner(str(args.projectName)), oneFile(str(args.checkpoint), str(args.path))),
  agent_checkpoint_restore: (args) => {
    const id = str(args.checkpoint);
    const p = owner(str(args.projectName));
    const undone = taken.get(id);
    if (!undone) return undo(p, reach(id, args.since === true || args.whole === true));
    taken.delete(id);
    putBack(p, undone.changes);
    mark(undone.files, false);
    emitEvent("git-changed", { path: p.root, files: null });
    return {};
  },
};
