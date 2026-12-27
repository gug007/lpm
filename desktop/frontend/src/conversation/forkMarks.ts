import { resumableSessionOf } from "../agentSession";
import { forkedSessionOf } from "../forkSession";
import { terminalDisplayLabel, type TerminalInstance } from "../paneTree";
import { startsTurn } from "./teammates";
import type { ConversationItem } from "./types";

// Where a chat and a fork of it part: in the fork, where its own turns start;
// in the chat it was forked from, after the turn it was cut at.
export interface ForkMark {
  id: string;
  kind: "from" | "into";
  /** The other chat's name. */
  label: string;
  /** When the fork was made, in ms. */
  at: number;
  /** For "into": the entry whose turn the fork ends with; absent when it took the whole chat. */
  cut?: string;
  /** The other chat's tab, while it's open. */
  tab?: string;
}

const sessionIdOf = (tab: TerminalInstance) => resumableSessionOf(tab)?.sessionId;

// What a fork branched from. A fork made before lpm kept it says so in its
// launch, unless it was cut at a message.
export function forkSourceOf(tab: TerminalInstance): string | undefined {
  return tab.forkOf?.from ?? forkedSessionOf(tab.startCmd) ?? undefined;
}

// The marks tab `self` draws, from the project's tabs.
export function forkMarksOf(self: TerminalInstance, tabs: TerminalInstance[]): ForkMark[] {
  const marks: ForkMark[] = [];
  const own = sessionIdOf(self);
  const from = forkSourceOf(self);
  if (self.forkOf) {
    const source = from ? tabs.find((t) => t.id !== self.id && sessionIdOf(t) === from) : undefined;
    marks.push({ id: "from", kind: "from", label: self.forkOf.label, at: self.forkOf.at, tab: source?.id });
  }
  if (!own) return marks;
  for (const tab of tabs) {
    if (tab.id === self.id || !tab.forkOf || forkSourceOf(tab) !== own) continue;
    marks.push({
      id: tab.id,
      kind: "into",
      label: terminalDisplayLabel(tab),
      at: tab.forkOf.at,
      ...(tab.forkOf.cut ? { cut: tab.forkOf.cut } : {}),
      tab: tab.id,
    });
  }
  return marks;
}

// One string per set of marks, so a chat draws its rows again only when they change.
export function forkMarksKey(marks: ForkMark[]): string {
  return marks.map((m) => [m.id, m.kind, m.label, m.at, m.cut ?? "", m.tab ?? ""].join("\u0000")).join("\u0001");
}

// Hands each mark to the first turn after the split: a fork's own first turn,
// or the one after the turn it was cut at. A mark whose cut isn't among the
// turns read so far belongs further back, where it can't be drawn.
export function forkPlacer(marks: ForkMark[]) {
  let pending = marks;
  const seen = new Set<string>();
  return {
    before(turn: ConversationItem[]): ForkMark[] {
      const start = turn[0];
      const at = startsTurn(start) ? start?.at : undefined;
      const due = pending.filter((m) => (m.cut ? seen.has(m.cut) : at !== undefined && at > m.at));
      if (due.length > 0) pending = pending.filter((m) => !due.includes(m));
      for (const item of turn) seen.add(item.id);
      return due;
    },
    rest(): ForkMark[] {
      return pending.filter((m) => !m.cut || seen.has(m.cut));
    },
  };
}
