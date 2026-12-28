import { folderName } from "../path";
import { noticeKind } from "./notices";
import { startsTurn } from "./teammates";
import { turnUndoOf, type TurnUndo } from "../undoTurn/undoTurn";
import type { ConversationItem, ToolItem } from "./types";

// The files a turn changed, added up from its edits.
export interface ChangedFile {
  path: string;
  name: string;
  added?: number;
  removed?: number;
  /** The turn made it. */
  created?: true;
  /** What the turn did to it was undone. */
  undone?: true;
  /** The turn's edits of it, oldest first, whose diffs open under its row. */
  edits?: string[];
}

// What a finished turn came to, under its last entry.
export interface TurnEnd {
  /** Seconds; left out when the turn's work line, or the stop it ends on, says it. */
  worked?: number;
  files?: ChangedFile[];
  /** lpm saved the files before the turn, so it can be undone. */
  undo?: TurnUndo;
}

export function workedOf(turn: ConversationItem[]): number | undefined {
  const start = turn[0]?.at;
  const end = turn[turn.length - 1]?.at;
  const span = start !== undefined && end !== undefined ? (end - start) / 1000 : undefined;
  return span !== undefined && span >= 1 ? span : undefined;
}

export function turnEnd(turn: ConversationItem[], worked: number | undefined): TurnEnd | null {
  const prompt = turn[0];
  if (!startsTurn(prompt) || turn.length < 2) return null;
  const last = turn[turn.length - 1];
  if (last.kind === "notice" && noticeKind(last) === "interrupted") worked = undefined;
  const files = changedFiles(turn);
  const undo = turnUndoOf(prompt, turn, files);
  if (worked === undefined && !files && !undo) return null;
  return undo ? { worked, files, undo } : { worked, files };
}

const sum = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));

// By default only for more than one edit: a single one's line already says it all.
export function changedFiles(items: ConversationItem[], least = 2): ChangedFile[] | undefined {
  const edits = items.filter(
    (item): item is ToolItem => item.kind === "tool" && item.what === "edit" && item.state === "done" && !!item.path,
  );
  if (edits.length < least) return undefined;
  const [prompt] = items;
  const undone = prompt?.kind === "prompt" ? prompt.undoneFiles : undefined;
  const files: ChangedFile[] = [];
  for (const edit of edits) {
    const path = edit.path!;
    const known = files.find((file) => file.path === path);
    if (known) {
      known.added = sum(known.added, edit.added);
      known.removed = sum(known.removed, edit.removed);
      known.edits?.push(edit.id);
    } else {
      files.push({
        path,
        name: edit.subject || folderName(path) || path,
        added: edit.added,
        removed: edit.removed,
        ...(edit.verb === "Created" ? { created: true as const } : {}),
        ...(undone?.includes(path) ? { undone: true as const } : {}),
        edits: [edit.id],
      });
    }
  }
  return files;
}

export const filesTotal = (files: { added?: number; removed?: number }[], side: "added" | "removed") =>
  files.reduce((n, file) => n + (file[side] ?? 0), 0);
