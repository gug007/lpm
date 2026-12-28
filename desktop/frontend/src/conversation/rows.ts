import { HOUR, startOfDay } from "../sendLater/time";
import { markFailures } from "./failures";
import { forkPlacer, type ForkMark } from "./forkMarks";
import { replyMetaOf, type ReplyMeta } from "./replyMeta";
import { dayLabel } from "./rowLabels";
import { markOver } from "./stepsOver";
import { markSharedNames } from "./sharedNames";
import { stopRecap, type StopRecap } from "./stopRecap";
import { turnEnd, workedOf, type TurnEnd } from "./turnEnd";
import { tally, type WorkTally } from "./workTally";
import { startsTurn } from "./teammates";
import type { ConversationItem, NoticeItem, PromptItem, TeammateItem, TextItem, Todo, ToolItem } from "./types";

export { changedFiles, filesTotal, type ChangedFile, type TurnEnd } from "./turnEnd";
export { commandsLabel, dayLabel, gapLabel, lookupsLabel } from "./rowLabels";
export { rowHolds, sameItems, sameRow } from "./sameRow";
export { workParts } from "./workTally";

/** One line of a run of steps: a call, neighbouring reads and searches as one,
 *  neighbouring commands that are over as one, or in a finished turn's work,
 *  neighbouring edits as one. */
export type StepEntry =
  | { kind: "tool"; id: string; item: ToolItem }
  | { kind: Batch; id: string; calls: ToolItem[] };

type Batch = "lookups" | "commands" | "edits";

/** Whether more of the run some steps were cut from is right above or below them. */
export interface StepJoins {
  above: boolean;
  below: boolean;
}

/** A finished turn's work, between its prompt and its answer, behind one line. */
export interface TurnWork extends WorkTally {
  /** Seconds. */
  worked?: number;
  rows: ConversationRow[];
}

/** Where the detailed chat draws a row on its own that was inside another (`viewRows`). */
interface RowPlace {
  /** A finished turn's, under its work line. */
  inWork?: true;
}

export type ConversationRow = RowPlace & (
  | {
      kind: "item";
      id: string;
      item: PromptItem | TeammateItem | TextItem | NoticeItem;
      reply?: true;
      /** A reply written in more than one piece: the pieces before `item`. */
      lead?: TextItem[];
      /** A finished turn's reply: what it ran on and took. */
      meta?: ReplyMeta;
      /** The conversation's newest reply. */
      latest?: true;
      /** A stop that ended its turn: where the turn had got to. */
      recap?: StopRecap;
    }
  | {
      kind: "steps";
      id: string;
      steps: StepEntry[];
      /** The agent has written past them, in a turn still going: they fold behind one line. */
      over?: true;
      joins?: StepJoins;
    }
  | { kind: "agent"; id: string; item: ToolItem }
  /** Subagents sent off together, one after another with nothing between. */
  | { kind: "agents"; id: string; items: ToolItem[] }
  | { kind: "plan"; id: string; todos: Todo[] }
  /** A plan the agent put up for approval, as a document of its own. */
  | { kind: "proposal"; id: string; item: ToolItem }
  /** `open` when what it holds is drawn under it as rows of their own. */
  | { kind: "work"; id: string; work: TurnWork; open?: true }
  | { kind: "day"; id: string; label: string }
  | { kind: "gap"; id: string; hours: number }
  /** Where this chat and a fork of it part. */
  | { kind: "fork"; id: string; mark: ForkMark }
  | { kind: "turnEnd"; id: string; end: TurnEnd }
  /** The videos the agent makes for a prompt sent at `since`, by id (`withAgentVideos`). */
  | { kind: "videos"; id: string; ids: string[]; since: number }
);

type PlanItem = ToolItem & { todos: Todo[] };

const isPlan = (item: ConversationItem): item is PlanItem => item.kind === "tool" && item.todos !== undefined;
const isProposal = (item: ConversationItem): item is ToolItem => item.kind === "tool" && item.plan !== undefined;
const proposalRow = (item: ToolItem): ConversationRow => ({ kind: "proposal", id: item.id, item });

// The rows for `items`, oldest first, as lpm Link draws them:
// - neighbouring steps share one card, reads and searches among them folding
//   into one line, and commands too once they're over, the way the terminal
//   shows them, while a subagent gets a card of its own, or a line on one card
//   with the others sent off with it;
// - a finished turn's work, from its prompt to its answer, folds behind one
//   line, its neighbouring edits as one; a turn with no reply ends with the
//   files it changed, which a reply's own line says otherwise;
// - a turn with no such fold, the live one, folds each run of steps the agent
//   has written past behind a line of its own (`markOver`);
// - to-do updates draw as the list they leave: a finished turn's last one where
//   it happened, while the live turn's newest is pinned under the list (`livePlan`);
// - a plan put up for approval is a document of its own, kept out of the fold,
//   under its prompt;
// - a finished turn's closing words are its reply, which stays out of the fold
//   and keeps its actions under it, drawn as one entry when written in pieces;
// - a turn the reader stopped says, at the stop, the to-dos it had done, the
//   files it had edited and what was next;
// - a failed call that a later run of the same step in its turn put right is
//   retried, the live turn's too, so it reads the same everywhere, and one
//   another step worked after is one the agent got past;
// - an edit whose file shares its name with another the turn edited says its folder;
// - a day divider where the date changes, and a gap where a prompt comes over
//   an hour after what came before;
// - where this chat and a fork of it part (`forks`), a mark before the first
//   turn after the split.
// The last turn counts as finished only once the agent isn't `live`, and one of
// `unfolded`, by the entry it starts at, not at all: the reader is in it. A run of
// steps breaks at `splitAt`, so the reader's "New" divider can go between two.
export function conversationRows(
  items: ConversationItem[],
  live: boolean,
  {
    splitAt,
    now = Date.now(),
    forks = [],
    unfolded,
  }: { splitAt?: string; now?: number; forks?: ForkMark[]; unfolded?: ReadonlySet<string> } = {},
): ConversationRow[] {
  const rows: ConversationRow[] = [];
  const forked = forkPlacer(forks);
  const forkRow = (mark: ForkMark): ConversationRow => ({ kind: "fork", id: `fork:${mark.id}`, mark });
  const day = dayMarks(now);
  const draw = (part: ConversationItem[], plan?: ToolItem, reply?: Reply, work = false) =>
    drawn(part, { dayOf: day, plan, splitAt, reply, work });
  const starts = items.flatMap((item, i) => (i === 0 || startsTurn(item) ? [i] : []));
  let lastAt: number | undefined;
  starts.forEach((start, n) => {
    const turn = markSharedNames(markFailures(items.slice(start, starts[n + 1] ?? items.length)));
    const finished = (n < starts.length - 1 || !live) && !unfolded?.has(turn[0].id);
    const prompt = startsTurn(turn[0]) ? turn[0] : undefined;
    rows.push(...forked.before(turn).map(forkRow));
    if (prompt?.at !== undefined && lastAt !== undefined) {
      const away = prompt.at - lastAt;
      if (away >= HOUR && startOfDay(prompt.at) === startOfDay(lastAt)) {
        rows.push({ kind: "gap", id: `gap:${prompt.id}`, hours: Math.floor(away / HOUR) });
      }
    }
    const plan = finished ? turn.findLast(isPlan) : undefined;
    const words = finished ? closingWords(turn) : undefined;
    const recap = finished ? stopRecap(turn) : undefined;
    // A prompt sent while a step runs starts a turn of its own: the step went on
    // into it, so its start is no end to time the turn before by.
    const ranOn = n < starts.length - 1 && turn[turn.length - 1].kind === "tool";
    const worked = prompt && !ranOn ? workedOf(turn) : undefined;
    const fold = prompt && finished ? foldOf(turn, words) : undefined;
    // A stopped turn's recap says the files it changed, so its reply's line needn't.
    const reply = words && { words, meta: replyMetaOf(turn, words, worked, !recap, fold !== undefined) };
    if (fold) {
      const proposals = turn.slice(1, fold).filter(isProposal);
      const work = turn.slice(1, fold).filter((item) => !proposals.includes(item as ToolItem));
      rows.push(...draw(turn.slice(0, 1)));
      rows.push(...proposals.map(proposalRow));
      rows.push({
        kind: "work",
        id: `work:${turn[0].id}`,
        work: { worked, ...tally(work), rows: draw(work, plan, undefined, true) },
      });
      rows.push(...draw(turn.slice(fold), plan, reply));
    } else {
      rows.push(...markOver(draw(turn, plan, reply)));
    }
    if (recap) {
      const at = rows.findLastIndex((row) => row.id === recap.notice.id);
      if (at !== -1) rows[at] = { ...rows[at], recap } as ConversationRow;
    }
    if (finished && !reply && !recap) {
      const end = turnEnd(turn, fold ? undefined : worked);
      if (end) rows.push({ kind: "turnEnd", id: `turnEnd:${turn[0].id}`, end });
    }
    lastAt = turn.findLast((item) => item.at !== undefined)?.at ?? lastAt;
  });
  rows.push(...forked.rest().map(forkRow));
  const newest = rows.findLastIndex((row) => row.kind === "item" && row.reply);
  if (newest !== -1) rows[newest] = { ...rows[newest], latest: true } as ConversationRow;
  return rows;
}

// Where a day starts: the first one only when it isn't today.
function dayMarks(now: number) {
  const today = startOfDay(now);
  let lastDay: number | undefined;
  return (item: ConversationItem): string | undefined => {
    if (item.at === undefined) return undefined;
    const day = startOfDay(item.at);
    const starts = day !== lastDay && (lastDay !== undefined || day !== today);
    lastDay = day;
    return starts ? dayLabel(day, now) : undefined;
  };
}

interface Reply {
  words: TextItem[];
  meta?: ReplyMeta;
}

interface Drawing {
  dayOf: (item: ConversationItem) => string | undefined;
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
  let batch: { kind: Batch; calls: ToolItem[] } | undefined;
  // The subagents sent off since an entry of any other kind.
  let agents: ToolItem[] = [];
  const settle = () => {
    if (!batch) return;
    const { kind, calls } = batch;
    if (calls.filter((call) => call.what !== "think").length > 1) run.push({ kind, id: `${kind}:${calls[0].id}`, calls });
    else for (const call of calls) run.push({ kind: "tool", id: call.id, item: call });
    batch = undefined;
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
      rows.push({ kind: "day", id: `day:${item.id}`, label: day });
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
    } else if (item.plan !== undefined) {
      flush();
      rows.push(proposalRow(item));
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
    } else {
      const kind = batchOf(item, batch?.kind, work);
      if (kind !== batch?.kind) settle();
      if (kind) (batch ??= { kind, calls: [] }).calls.push(item);
      else run.push({ kind: "tool", id: item.id, item });
    }
  }
  flush();
  return rows;
}

// The run of calls drawn as one line once it holds more than one that a thought
// doesn't join: reads and searches, commands that are over (one still running
// keeps its own line, with its clock and what it prints), or a finished turn's
// edits. A thought between reads or commands stays in their run rather than
// breaking it up.
function batchOf(item: ToolItem, open: Batch | undefined, work: boolean): Batch | undefined {
  if (item.what === "read" || item.what === "search") return "lookups";
  if (item.what === "run" && item.state !== "running") return "commands";
  if (work && item.what === "edit" && item.state === "done") return "edits";
  return item.what === "think" && open !== "edits" ? open : undefined;
}

export const firstCall = (entry: StepEntry) => (entry.kind === "tool" ? entry.item : entry.calls[0]);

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
// agent works on it, with the entry the finished turn's plan row takes its id from.
export function livePlan(items: ConversationItem[]): { id: string; todos: Todo[] } | null {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (startsTurn(item)) return null;
    if (isPlan(item)) return item.todos.length ? { id: item.id, todos: item.todos } : null;
  }
  return null;
}

