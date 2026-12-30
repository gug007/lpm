import { firstCall, rowHolds, type ConversationRow, type StepEntry } from "./rows";
import { stepLines } from "./stepLines";
import type { ChatView } from "../store/settings";
import type { ConversationItem } from "./types";

type StepsRow = Extract<ConversationRow, { kind: "steps" }>;

const WORK: ReadonlySet<ConversationRow["kind"]> = new Set(["work", "steps", "agent", "agents", "plan"]);

/** Whether an entry is said rather than done: what the focus view shows. */
export const isSaid = (item: ConversationItem) => item.kind !== "tool";

/**
 * The conversation's `rows` as `view` draws them. `kept` says whether the
 * reader opened or shut a turn's work, when they did.
 * - normal: as they are;
 * - focus: without the agent's work. A turn's work opened from elsewhere, such
 *   as on the way to a pinned message in it, shows until it's shut;
 * - detailed: a turn's work under its line, and each step, a row of its own, so
 *   only those near the screen are drawn. Work the reader shut is one line.
 */
export function viewRows(
  rows: ConversationRow[],
  view: ChatView,
  kept: (id: string) => boolean | undefined,
): ConversationRow[] {
  if (view === "normal") return rows;
  if (view === "focus") {
    return rows.filter((row) => !WORK.has(row.kind) || (row.kind === "work" && kept(row.id))).map(withItsTime);
  }
  return rows.flatMap((row) => {
    if (row.kind !== "work") return stepByStep(row);
    if (kept(row.id) === false) return [row];
    const inside = row.work.rows.flatMap(stepByStep);
    return [{ ...row, open: true as const }, ...inside.map((inner) => ({ ...inner, inWork: true as const }))];
  });
}

// With no work line over it, the reply's own says how long the turn took.
function withItsTime(row: ConversationRow): ConversationRow {
  if (row.kind !== "item" || !row.meta?.workLine) return row;
  return { ...row, meta: { ...row.meta, workLine: undefined } };
}

function stepByStep(row: ConversationRow): ConversationRow[] {
  if (row.kind !== "steps") return [row];
  const steps = row.steps.flatMap<StepEntry>((entry) =>
    entry.kind === "tool" ? [entry] : entry.calls.map((item) => ({ kind: "tool", id: item.id, item })),
  );
  return stepLines(steps).map(({ entry, thought }, i, lines): StepsRow => {
    const line: StepEntry[] = thought ? [{ kind: "tool", id: thought.id, item: thought }, entry] : [entry];
    return {
      kind: "steps",
      id: `steps:${firstCall(line[0]).id}`,
      steps: line,
      joins: { above: i > 0, below: i < lines.length - 1 },
    };
  });
}

/** The first entry a row shows; none for a line between turns. */
export function entryOf(row: ConversationRow): string | undefined {
  switch (row.kind) {
    case "item":
    case "agent":
    case "proposal":
      return row.item.id;
    case "agents":
      return row.items[0].id;
    case "plan":
      return row.id;
    case "steps":
      return firstCall(row.steps[0]).id;
    case "work":
      return row.work.rows.map(entryOf).find((id) => id !== undefined);
    default:
      return undefined;
  }
}

/**
 * The row of `shown` where entry `id` is, or the next one down when this view
 * of the conversation, all of which is `rows`, leaves it out.
 */
export function rowAt(id: string, rows: ConversationRow[], shown: ConversationRow[]): string | undefined {
  const holder = shown.find((row) => rowHolds(row, id));
  if (holder) return holder.id;
  const ids = new Set(shown.map((row) => row.id));
  const from = rows.findIndex((row) => rowHolds(row, id));
  return from === -1 ? undefined : rows.slice(from).find((row) => ids.has(row.id))?.id;
}

/** The row of `shown` with what row `id` of those drawn before, `was`, held; none once that's gone from the chat. */
export function rowInstead(
  id: string,
  was: ConversationRow[],
  rows: ConversationRow[],
  shown: ConversationRow[],
): string | undefined {
  if (shown.some((row) => row.id === id)) return id;
  const gone = was.find((row) => row.id === id);
  const entry = gone && entryOf(gone);
  return entry && rowAt(entry, rows, shown);
}

/** Where the reader is in `shown` once row `id` of what was drawn before, `was`, has gone. */
export const standIn = (...at: Parameters<typeof rowInstead>): string | undefined =>
  rowInstead(...at) ?? at[3].at(-1)?.id;
