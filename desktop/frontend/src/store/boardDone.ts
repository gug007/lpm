import { create } from "zustand";
import type { BoardCard } from "../boardModel";
import { readLocalJson, writeLocalJson } from "../localJson";

// The cards the user called done when no merged pull request could say so,
// each by its key with when, kept on this Mac. A turn the agent starts after
// that opens the card again.
const KEY = "lpm-board-done";
// Cards come and go with their agents, so the oldest marks fall away past this.
const KEEP = 200;

type Marks = Record<string, number>;

interface BoardDoneStore {
  marks: Marks;
  markDone: (key: string) => void;
  unmarkDone: (key: string) => void;
}

function readMarks(): Marks {
  return readLocalJson<Marks>(
    KEY,
    (value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
      return Object.fromEntries(
        Object.entries(value).filter((entry): entry is [string, number] => Number.isFinite(entry[1])),
      );
    },
    {},
  );
}

const newest = (marks: Marks): Marks =>
  Object.fromEntries(
    Object.entries(marks)
      .sort((a, b) => b[1] - a[1])
      .slice(0, KEEP),
  );

export const useBoardDone = create<BoardDoneStore>((set, get) => {
  const keep = (marks: Marks) => {
    set({ marks });
    writeLocalJson(KEY, marks);
  };
  return {
    marks: readMarks(),
    markDone: (key) => keep(newest({ ...get().marks, [key]: Date.now() })),
    unmarkDone: (key) => {
      if (!(key in get().marks)) return;
      const rest = { ...get().marks };
      delete rest[key];
      keep(rest);
    },
  };
});

/** Whether the user called the card done since its agent last started a turn. */
export function doneIn(marks: Marks, card: BoardCard): boolean {
  const at = marks[card.key];
  return at !== undefined && (card.agent.since ?? 0) <= at;
}
