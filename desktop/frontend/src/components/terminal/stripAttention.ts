import { listPhrase } from "../../cronDescribe";
import type { StripEntry } from "./TabOverflowChip";

export type StripMark = "needs-you" | "crashed" | "error" | "done";

// Most urgent first. A crash outranks an agent's problem: nothing serves that
// port until it is seen to.
const SAYS: { mark: StripMark; one: string; many: string }[] = [
  { mark: "needs-you", one: "needs you", many: "need you" },
  { mark: "crashed", one: "crashed", many: "crashed" },
  { mark: "error", one: "has a problem", many: "have a problem" },
  { mark: "done", one: "is done", many: "are done" },
];

const markOf = (entry: StripEntry): StripMark | null =>
  entry.crashed ? "crashed" : entry.agent && entry.agent.state !== "working" ? entry.agent.state : null;

/** What the tabs behind a hidden-tab count want: the most urgent mark, and every
 *  tab that wants something in words. A finish is only named when nothing is
 *  waiting on the user. */
export function stripAttention(entries: StripEntry[]): { mark: StripMark; text: string } | null {
  const found = SAYS.flatMap(({ mark, one, many }) => {
    const names = entries.filter((entry) => markOf(entry) === mark).map((entry) => entry.label);
    return names.length > 0 ? [{ mark, text: `${listPhrase(names)} ${names.length === 1 ? one : many}` }] : [];
  });
  if (found.length === 0) return null;
  const urgent = found.filter(({ mark }) => mark !== "done");
  return { mark: found[0].mark, text: (urgent.length > 0 ? urgent : found).map(({ text }) => text).join(", ") };
}
