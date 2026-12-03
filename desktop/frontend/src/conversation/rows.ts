import { HOUR, startOfDay } from "../sendLater/time";
import { replyMetaOf, type ReplyMeta } from "./replyMeta";
import { turnEnd, workedOf, type TurnEnd } from "./turnEnd";
import { tally, type WorkTally } from "./workTally";
import { opensTurn } from "./teammates";
import type { ConversationItem, NoticeItem, PromptItem, TeammateItem, TextItem, Todo, ToolItem } from "./types";

export { changedFiles, filesTotal, type ChangedFile, type TurnEnd } from "./turnEnd";
export { dayLabel, gapLabel, lookupsLabel } from "./rowLabels";
export { rowHolds, sameItems, sameRow } from "./sameRow";
export { workParts } from "./workTally";

/** One line of a run of steps: a call, neighbouring reads and searches as one,
 *  or in a finished turn's work, neighbouring edits as one. */
export type StepEntry =
  | { kind: "tool"; id: string; item: ToolItem }
  | { kind: "lookups"; id: string; calls: ToolItem[] }
  | { kind: "edits"; id: string; calls: ToolItem[] };

/** A finished turn's work, between its prompt and its answer, behind one line. */
export interface TurnWork extends WorkTally {
  /** Seconds. */
  worked?: number;
  rows: ConversationRow[];
}

export type ConversationRow =
  | {
      kind: "item";
      id: string;
      item: PromptItem | TeammateItem | TextItem | NoticeItem;
      reply?: true;
      /** A reply written in more than one piece: the pieces before `item`. */
      lead?: TextItem[];
      /** A finished turn's reply: what it ran on and took. */
      meta?: ReplyMeta;
    }
  | { kind: "steps"; id: string; steps: StepEntry[] }
  | { kind: "agent"; id: string; item: ToolItem }
  /** Subagents sent off together, one after another with nothing between. */
  | { kind: "agents"; id: string; items: ToolItem[] }
  | { kind: "plan"; id: string; todos: Todo[] }
  | { kind: "work"; id: string; work: TurnWork }
  | { kind: "day"; id: string; day: number }
  | { kind: "gap"; id: string; hours: number }
  | { kind: "turnEnd"; id: string; end: TurnEnd };

type PlanItem = ToolItem & { todos: Todo[] };

const isPlan = (item: ConversationItem): item is PlanItem => item.kind === "tool" && item.todos !== undefined;

// The rows for `items`, oldest first, as lpm Link draws them:
// - neighbouring steps share one card, reads and searches among them folding
//   into one line, and a subagent gets a card of its own, or a line on one
//   card with the others sent off with it;
// - a finished turn's work, from its prompt to its answer, folds behind one
//   line, its neighbouring edits as one, and the turn ends with the files it
//   changed;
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
  const draw = (part: ConversationItem[], plan?: ToolItem, reply?: Reply, work = false) =>
    drawn(part, { dayOf: day, plan, splitAt, reply, work });
  const starts = items.flatMap((item, i) => (i === 0 || opensTurn(item) ? [i] : []));
  let lastAt: number | undefined;
  starts.forEach((start, n) => {
    const turn = items.slice(start, starts[n + 1] ?? items.length);
    const finished = n < starts.length - 1 || !live;
    const prompt = opensTurn(turn[0]) ? turn[0] : undefined;
    if (prompt?.at !== undefined && lastAt !== undefined) {
      const away = prompt.at - lastAt;
      if (away >= HOUR && startOfDay(prompt.at) === startOfDay(lastAt)) {
        rows.push({ kind: "gap", id: `gap:${prompt.id}`, hours: Math.floor(away / HOUR) });
      }
    }
    const plan = finished ? turn.findLast(isPlan) : undefined;
    const words = finished ? closingWords(turn) : undefined;
    const reply = words && { words, meta: replyMetaOf(turn, words) };
    const fold = prompt && finished ? foldOf(turn, words) : undefined;
    if (fold) {
      const work = turn.slice(1, fold);
      rows.push(...draw(turn.slice(0, 1)));
      rows.push({
        kind: "work",
        id: `work:${turn[0].id}`,
        work: { worked: workedOf(turn), ...tally(work), rows: draw(work, plan, undefined, true) },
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

interface Reply {
  words: TextItem[];
  meta?: ReplyMeta;
}

interface Drawing {
  dayOf: (item: ConversationItem) => number | undefined;
  plan?: ToolItem;
  splitAt?: string;
  reply?: Reply;
  /** A finished turn's work, whose neighbouring edits draw as one line. */
  work: boolean;
}

function drawn(part: ConversationItem[], { dayOf, plan, splitAt, reply, work }: Drawing): ConversationRow[] {
  const rows: ConversationRow[] = [];
  const last = reply?.words.at(-1);
  const lead = reply?.words.slice(0, -1);
  let run: StepEntry[] = [];
  let lookups: ToolItem[] = [];
  let edits: ToolItem[] = [];
  // The subagents sent off since an entry of any other kind.
  let agents: ToolItem[] = [];
  const settle = () => {
    if (lookups.filter(isLookup).length > 1) run.push({ kind: "lookups", id: `lookups:${lookups[0].id}`, calls: lookups });
    else for (const call of lookups) run.push({ kind: "tool", id: call.id, item: call });
    if (edits.length > 1) run.push({ kind: "edits", id: `edits:${edits[0].id}`, calls: edits });
    else for (const call of edits) run.push({ kind: "tool", id: call.id, item: call });
    lookups = [];
    edits = [];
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
    const sentWith = day === undefined && item.id !== splitAt ? agents : [];
    agents = [];
    if (item.kind !== "tool") {
      flush();
      if (item === last) {
        rows.push({
          kind: "item",
          id: item.id,
          item,
          reply: true,
          ...(lead?.length ? { lead } : {}),
          ...(reply?.meta ? { meta: reply.meta } : {}),
        });
      } else if (!lead?.some((piece) => piece === item)) rows.push({ kind: "item", id: item.id, item });
    } else if (item.todos) {
      if (item !== plan || item.todos.length === 0) continue;
      flush();
      rows.push({ kind: "plan", id: item.id, todos: item.todos });
    } else if (item.agent) {
      flush();
      agents = [...sentWith, item];
      if (sentWith.length > 0) rows.pop();
      rows.push(
        agents.length > 1
          ? { kind: "agents", id: `agents:${agents[0].id}`, items: agents }
          : { kind: "agent", id: item.id, item },
      );
    } else if (isLookup(item) || (item.what === "think" && lookups.length > 0)) {
      // A thought between reads stays in their run rather than breaking it up.
      if (edits.length > 0) settle();
      lookups.push(item);
    } else if (work && item.what === "edit" && item.state === "done") {
      if (lookups.length > 0) settle();
      edits.push(item);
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

// The to-do list the live turn last left, pinned under the list while the
// agent works on it.
export function livePlan(items: ConversationItem[]): Todo[] | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (opensTurn(item)) return null;
    if (isPlan(item)) return item.todos.length ? item.todos : null;
  }
  return null;
}

