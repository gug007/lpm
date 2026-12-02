import { count } from "../count";
import { folderName } from "../path";
import { dayOffset, startOfDay } from "../sendLater/time";
import { isLookup, type ConversationItem, type ToolItem } from "./types";

// The files a turn changed, added up from its edits.
export interface ChangedFile {
  path: string;
  name: string;
  added?: number;
  removed?: number;
}

// What a finished turn came to, under its last entry.
export interface TurnEnd {
  /** The turn's prompt. */
  turn: string;
  /** Seconds. */
  worked?: number;
  files?: ChangedFile[];
}

export type ConversationRow =
  | { kind: "item"; id: string; item: ConversationItem }
  | { kind: "lookups"; id: string; calls: ToolItem[] }
  | { kind: "day"; id: string; day: number }
  | { kind: "turnEnd"; id: string; end: TurnEnd };

// The rows for `items`, oldest first, as lpm Link draws them: runs of reads and
// searches fold into one line, a day divider where the date changes, and each
// finished turn ends with how long it took and what it changed. The last turn
// counts as finished only once the agent isn't `live`.
export function conversationRows(
  items: ConversationItem[],
  live: boolean,
  now = Date.now(),
): ConversationRow[] {
  const rows: ConversationRow[] = [];
  const today = startOfDay(now);
  let run: ToolItem[] = [];
  let turn = 0;
  let lastDay: number | undefined;
  const flush = () => {
    if (run.length > 1) rows.push({ kind: "lookups", id: `lookups:${run[0].id}`, calls: run });
    else for (const item of run) rows.push({ kind: "item", id: item.id, item });
    run = [];
  };
  const close = (end: number) => {
    const finished = turnEnd(items.slice(turn, end));
    if (finished) rows.push({ kind: "turnEnd", id: `turnEnd:${finished.turn}`, end: finished });
  };
  items.forEach((item, index) => {
    if (item.kind === "prompt" && index > turn) {
      flush();
      close(index);
      turn = index;
    }
    if (item.at !== undefined) {
      const day = startOfDay(item.at);
      if (day !== lastDay && (lastDay !== undefined || day !== today)) {
        flush();
        rows.push({ kind: "day", id: `day:${item.id}`, day });
      }
      lastDay = day;
    }
    if (isLookup(item)) {
      run.push(item);
    } else {
      flush();
      rows.push({ kind: "item", id: item.id, item });
    }
  });
  flush();
  if (!live) close(items.length);
  return rows;
}

// Whether a row draws the same as before: entries the feed didn't change keep
// their identity, so a view needn't draw them again.
export function sameRow(a: ConversationRow, b: ConversationRow): boolean {
  switch (a.kind) {
    case "item":
      return b.kind === "item" && a.item === b.item;
    case "lookups":
      return b.kind === "lookups" && a.calls.length === b.calls.length && a.calls.every((call, i) => call === b.calls[i]);
    case "day":
      return b.kind === "day" && a.day === b.day;
    case "turnEnd":
      return b.kind === "turnEnd" && JSON.stringify(a.end) === JSON.stringify(b.end);
  }
}

function turnEnd(items: ConversationItem[]): TurnEnd | null {
  const prompt = items[0];
  if (!prompt || prompt.kind !== "prompt" || items.length < 2) return null;
  const last = items[items.length - 1];
  const span = prompt.at !== undefined && last.at !== undefined ? (last.at - prompt.at) / 1000 : undefined;
  const worked = span !== undefined && span >= 1 ? span : undefined;
  const files = changedFiles(items);
  if (worked === undefined && !files) return null;
  return { turn: prompt.id, worked, files };
}

const sum = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));

// Only for more than one edit: a single one's line already says it all.
export function changedFiles(items: ConversationItem[]): ChangedFile[] | undefined {
  const edits = items.filter(
    (item): item is ToolItem => item.kind === "tool" && item.what === "edit" && item.state === "done" && !!item.path,
  );
  if (edits.length < 2) return undefined;
  const files: ChangedFile[] = [];
  for (const edit of edits) {
    const path = edit.path!;
    const known = files.find((file) => file.path === path);
    if (known) {
      known.added = sum(known.added, edit.added);
      known.removed = sum(known.removed, edit.removed);
    } else {
      files.push({ path, name: edit.subject || folderName(path) || path, added: edit.added, removed: edit.removed });
    }
  }
  return files;
}

export const filesTotal = (files: ChangedFile[], side: "added" | "removed") =>
  files.reduce((n, file) => n + (file[side] ?? 0), 0);

// "Read 3 files", "Searched twice", "Read 2 files, searched once", or what the
// last call is at while the agent is still going.
export function lookupsLabel(calls: ToolItem[], live: boolean): string {
  const last = calls[calls.length - 1];
  if (live && last?.state === "running") return last.what === "read" ? "Reading…" : "Searching…";
  const reads = calls.filter((call) => call.what === "read").length;
  const searches = calls.length - reads;
  const times = searches === 1 ? "once" : searches === 2 ? "twice" : `${searches} times`;
  if (reads === 0) return `Searched ${times}`;
  const read = `Read ${count(reads, "file", "files")}`;
  return searches === 0 ? read : `${read}, searched ${times}`;
}

const thisYearFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric" });
const otherYearFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });

// "Today", "Yesterday", or the date.
export function dayLabel(day: number, now = Date.now()): string {
  const offset = dayOffset(day, now);
  if (offset === 0) return "Today";
  if (offset === -1) return "Yesterday";
  const thisYear = new Date(day).getFullYear() === new Date(now).getFullYear();
  return (thisYear ? thisYearFormat : otherYearFormat).format(day);
}
