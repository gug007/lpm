import { count } from "../count";
import { folderName } from "../path";
import { dayOffset, HOUR, startOfDay } from "../sendLater/time";
import { failures } from "./failures";
import type { ConversationItem, NoticeItem, PromptItem, TextItem, Todo, ToolItem } from "./types";

// The files a turn changed, added up from its edits.
export interface ChangedFile {
  path: string;
  name: string;
  added?: number;
  removed?: number;
  /** The turn made it. */
  created?: true;
}

// What a finished turn came to, under its last entry.
export interface TurnEnd {
  /** Seconds; left out when the turn's work line says it. */
  worked?: number;
  files?: ChangedFile[];
}

/** One line of a run of steps: a call, or neighbouring reads and searches as one. */
export type StepEntry =
  | { kind: "tool"; id: string; item: ToolItem }
  | { kind: "lookups"; id: string; calls: ToolItem[] };

/** A finished turn's work, between its prompt and its answer, behind one line. */
export interface TurnWork {
  /** Seconds. */
  worked?: number;
  steps: number;
  /** Files edited. */
  edited: number;
  /** Commands run. */
  ran: number;
  /** Calls still failed when the turn ended, shown without opening it. */
  failed: ToolItem[];
  /** Failed calls a later run of the same step put right. */
  fixed: number;
  rows: ConversationRow[];
}

export type ConversationRow =
  | {
      kind: "item";
      id: string;
      item: PromptItem | TextItem | NoticeItem;
      reply?: true;
      /** A reply written in more than one piece: the pieces before `item`. */
      lead?: TextItem[];
    }
  | { kind: "steps"; id: string; steps: StepEntry[] }
  | { kind: "agent"; id: string; item: ToolItem }
  | { kind: "plan"; id: string; todos: Todo[] }
  | { kind: "work"; id: string; work: TurnWork }
  | { kind: "day"; id: string; day: number }
  | { kind: "gap"; id: string; hours: number }
  | { kind: "turnEnd"; id: string; end: TurnEnd };

type PlanItem = ToolItem & { todos: Todo[] };

const isPlan = (item: ConversationItem): item is PlanItem => item.kind === "tool" && item.todos !== undefined;

// The rows for `items`, oldest first, as lpm Link draws them:
// - neighbouring steps share one card, reads and searches among them folding
//   into one line, and a subagent gets a card of its own;
// - a finished turn's work, from its prompt to its answer, folds behind one
//   line, and the turn ends with the files it changed;
// - to-do updates draw as the list they leave: a finished turn's last one where
//   it happened, while the live turn's newest is pinned under the list (`livePlan`);
// - a finished turn's closing words are its reply, which stays out of the fold
//   and keeps its actions under it, drawn as one entry when written in pieces;
// - a day divider where the date changes, and a gap where a prompt comes over
//   an hour after what came before.
// The last turn counts as finished only once the agent isn't `live`. A run of
// steps breaks at `splitAt`, so the reader's "New" divider can go between two.
export function conversationRows(
  items: ConversationItem[],
  live: boolean,
  { splitAt, now = Date.now() }: { splitAt?: string; now?: number } = {},
): ConversationRow[] {
  const rows: ConversationRow[] = [];
  const day = dayMarks(now);
  const draw = (part: ConversationItem[], plan?: ToolItem, reply?: TextItem[]) => drawn(part, day, plan, splitAt, reply);
  const starts = items.flatMap((item, i) => (i === 0 || item.kind === "prompt" ? [i] : []));
  let lastAt: number | undefined;
  starts.forEach((start, n) => {
    const turn = items.slice(start, starts[n + 1] ?? items.length);
    const finished = n < starts.length - 1 || !live;
    const prompt = turn[0].kind === "prompt" ? turn[0] : undefined;
    if (prompt?.at !== undefined && lastAt !== undefined) {
      const away = prompt.at - lastAt;
      if (away >= HOUR && startOfDay(prompt.at) === startOfDay(lastAt)) {
        rows.push({ kind: "gap", id: `gap:${prompt.id}`, hours: Math.floor(away / HOUR) });
      }
    }
    const plan = finished ? turn.findLast(isPlan) : undefined;
    const reply = finished ? closingWords(turn) : undefined;
    const fold = prompt && finished ? foldOf(turn, reply) : undefined;
    if (fold) {
      const work = turn.slice(1, fold);
      rows.push(...draw(turn.slice(0, 1)));
      rows.push({
        kind: "work",
        id: `work:${turn[0].id}`,
        work: { worked: workedOf(turn), ...tally(work), rows: draw(work, plan) },
      });
      rows.push(...draw(turn.slice(fold), plan, reply));
    } else {
      rows.push(...draw(turn, plan, reply));
    }
    if (finished) {
      const end = turnEnd(turn, fold !== undefined);
      if (end) rows.push({ kind: "turnEnd", id: `turnEnd:${turn[0].id}`, end });
    }
    lastAt = turn.findLast((item) => item.at !== undefined)?.at ?? lastAt;
  });
  return rows;
}

// Where a day starts: the first one only when it isn't today.
function dayMarks(now: number) {
  const today = startOfDay(now);
  let lastDay: number | undefined;
  return (item: ConversationItem): number | undefined => {
    if (item.at === undefined) return undefined;
    const day = startOfDay(item.at);
    const starts = day !== lastDay && (lastDay !== undefined || day !== today);
    lastDay = day;
    return starts ? day : undefined;
  };
}

function drawn(
  part: ConversationItem[],
  dayOf: (item: ConversationItem) => number | undefined,
  plan: ToolItem | undefined,
  splitAt: string | undefined,
  reply?: TextItem[],
): ConversationRow[] {
  const rows: ConversationRow[] = [];
  const last = reply?.at(-1);
  const lead = reply?.slice(0, -1);
  let run: StepEntry[] = [];
  let lookups: ToolItem[] = [];
  const settle = () => {
    if (lookups.filter(isLookup).length > 1) run.push({ kind: "lookups", id: `lookups:${lookups[0].id}`, calls: lookups });
    else for (const call of lookups) run.push({ kind: "tool", id: call.id, item: call });
    lookups = [];
  };
  const flush = () => {
    settle();
    if (run.length > 0) rows.push({ kind: "steps", id: `steps:${firstCall(run[0]).id}`, steps: run });
    run = [];
  };
  for (const item of part) {
    if (item.id === splitAt) flush();
    const day = dayOf(item);
    if (day !== undefined) {
      flush();
      rows.push({ kind: "day", id: `day:${item.id}`, day });
    }
    if (item.kind !== "tool") {
      flush();
      if (item === last) rows.push({ kind: "item", id: item.id, item, reply: true, ...(lead?.length ? { lead } : {}) });
      else if (!lead?.some((piece) => piece === item)) rows.push({ kind: "item", id: item.id, item });
    } else if (item.todos) {
      if (item !== plan || item.todos.length === 0) continue;
      flush();
      rows.push({ kind: "plan", id: item.id, todos: item.todos });
    } else if (item.agent) {
      flush();
      rows.push({ kind: "agent", id: item.id, item });
    } else if (isLookup(item) || (item.what === "think" && lookups.length > 0)) {
      // A thought between reads stays in their run rather than breaking it up.
      lookups.push(item);
    } else {
      settle();
      run.push({ kind: "tool", id: item.id, item });
    }
  }
  flush();
  return rows;
}

const isLookup = (item: ToolItem) => item.what === "read" || item.what === "search";

const firstCall = (entry: StepEntry) => (entry.kind === "tool" ? entry.item : entry.calls[0]);

// A turn's closing words: the run of text that ends with its last. The agent
// often writes them in more than one piece once its steps are done, and the
// summary is usually the first.
function closingWords(turn: ConversationItem[]): TextItem[] | undefined {
  const last = turn.findLastIndex((item) => item.kind === "text");
  if (last === -1) return undefined;
  let first = last;
  while (first > 0 && turn[first - 1].kind === "text") first--;
  return turn.slice(first, last + 1) as TextItem[];
}

// Where a finished turn's answer starts: its work runs from the prompt to its
// closing words, or to its last step when it ended without any. Only work with
// a step in it, and more than one entry, folds.
function foldOf(turn: ConversationItem[], words: TextItem[] | undefined): number | undefined {
  const answer = words ? turn.indexOf(words[0]) : -1;
  const end = answer > 0 ? answer : turn.findLastIndex((item) => item.kind === "tool") + 1;
  const work = turn.slice(1, end);
  return work.length > 1 && work.some((item) => item.kind === "tool" && item.what !== "think") ? end : undefined;
}

function tally(work: ConversationItem[]) {
  const calls = work.filter(
    (item): item is ToolItem => item.kind === "tool" && !item.todos && item.what !== "think",
  );
  const edited = new Set(
    calls.filter((call) => call.what === "edit" && call.state === "done" && call.path).map((call) => call.path),
  );
  return {
    steps: calls.length,
    edited: edited.size,
    ran: calls.filter((call) => call.what === "run").length,
    ...failures(calls),
  };
}

// "14 steps, edited 3 files, ran 4 commands".
export function workLabel(work: Pick<TurnWork, "steps" | "edited" | "ran">): string {
  return [
    count(work.steps, "step", "steps"),
    work.edited > 0 && `edited ${count(work.edited, "file", "files")}`,
    work.ran > 0 && `ran ${count(work.ran, "command", "commands")}`,
  ]
    .filter(Boolean)
    .join(", ");
}

export const gapLabel = (hours: number) => (hours === 1 ? "An hour later" : `${hours} hours later`);

// The to-do list the live turn last left, pinned under the list while the
// agent works on it.
export function livePlan(items: ConversationItem[]): Todo[] | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item.kind === "prompt") return null;
    if (isPlan(item)) return item.todos.length ? item.todos : null;
  }
  return null;
}

// Whether a row draws the same as before: entries the feed didn't change keep
// their identity, so a view needn't draw them again.
export function sameRow(a: ConversationRow, b: ConversationRow): boolean {
  if (a.kind !== b.kind || a.id !== b.id) return false;
  switch (a.kind) {
    case "item":
      return (
        a.item === (b as typeof a).item && a.reply === (b as typeof a).reply && sameItems(a.lead, (b as typeof a).lead)
      );
    case "agent":
      return a.item === (b as typeof a).item;
    case "plan":
      return a.todos === (b as typeof a).todos;
    case "steps":
      return sameSteps(a.steps, (b as typeof a).steps);
    case "work": {
      // Its totals all come from the calls its rows hold.
      const other = (b as typeof a).work;
      return (
        a.work.worked === other.worked &&
        a.work.rows.length === other.rows.length &&
        a.work.rows.every((row, i) => sameRow(row, other.rows[i]))
      );
    }
    case "day":
      return a.day === (b as typeof a).day;
    case "gap":
      return a.hours === (b as typeof a).hours;
    case "turnEnd":
      return JSON.stringify(a.end) === JSON.stringify((b as typeof a).end);
  }
}

const sameItems = (a: TextItem[] = [], b: TextItem[] = []) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

function sameSteps(a: StepEntry[], b: StepEntry[]): boolean {
  return (
    a.length === b.length &&
    a.every((entry, i) => {
      const other = b[i];
      if (entry.kind === "tool") return other.kind === "tool" && entry.item === other.item;
      return (
        other.kind === "lookups" &&
        entry.calls.length === other.calls.length &&
        entry.calls.every((call, j) => call === other.calls[j])
      );
    })
  );
}

// Whether entry `id` is in `row`, folded away or not.
export function rowHolds(row: ConversationRow, id: string): boolean {
  switch (row.kind) {
    case "item":
      return row.item.id === id || !!row.lead?.some((piece) => piece.id === id);
    case "agent":
      return row.item.id === id;
    case "plan":
      return row.id === id;
    case "steps":
      return row.steps.some((entry) =>
        entry.kind === "tool" ? entry.item.id === id : entry.calls.some((call) => call.id === id),
      );
    case "work":
      return row.work.rows.some((inner) => rowHolds(inner, id));
    default:
      return false;
  }
}

function workedOf(turn: ConversationItem[]): number | undefined {
  const start = turn[0]?.at;
  const end = turn[turn.length - 1]?.at;
  const span = start !== undefined && end !== undefined ? (end - start) / 1000 : undefined;
  return span !== undefined && span >= 1 ? span : undefined;
}

function turnEnd(turn: ConversationItem[], folded: boolean): TurnEnd | null {
  const prompt = turn[0];
  if (!prompt || prompt.kind !== "prompt" || turn.length < 2) return null;
  const worked = folded ? undefined : workedOf(turn);
  const files = changedFiles(turn);
  if (worked === undefined && !files) return null;
  return { worked, files };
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
      files.push({
        path,
        name: edit.subject || folderName(path) || path,
        added: edit.added,
        removed: edit.removed,
        ...(edit.verb === "Created" ? { created: true as const } : {}),
      });
    }
  }
  return files;
}

export const filesTotal = (files: ChangedFile[], side: "added" | "removed") =>
  files.reduce((n, file) => n + (file[side] ?? 0), 0);

// "Read 3 files", "Searched twice", "Read 2 files, searched once", or what the
// last call is at while the agent is still going.
export function lookupsLabel(run: ToolItem[], live: boolean): string {
  const calls = run.filter(isLookup);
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
