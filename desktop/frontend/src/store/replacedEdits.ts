import { create } from "zustand";
import { followPutBack, type PutBackAnswer, type SavedEdits } from "../followApi";

// Local edits syncs replaced, per synced copy, while the message about them is up.

export type PutBackProblem =
  | { kind: "failed"; reason: string }
  | { kind: "gone" }
  | { kind: "inTheWay"; answer: Extract<PutBackAnswer, { status: "inTheWay" }> };

export interface ReplacedEntry extends SavedEdits {
  busy: boolean;
  problem?: PutBackProblem;
}

export interface ReplacedCopy {
  macName: string;
  /// Newest first.
  entries: ReplacedEntry[];
  /// Some of them are back, so the other machine's version isn't here any more.
  restored: boolean;
}

const LISTED = 3;

interface ReplacedEditsState {
  copies: Record<string, ReplacedCopy>;
  add: (project: string, macName: string, saved: SavedEdits) => void;
  drop: (project: string, id: string) => void;
  forget: (project: string) => void;
}

const sameFiles = (a: SavedEdits, b: SavedEdits) =>
  a.count === b.count && a.files.join("\n") === b.files.join("\n");

export const useReplacedEdits = create<ReplacedEditsState>((set) => ({
  copies: {},
  add: (project, macName, saved) =>
    set(({ copies }) => {
      // A file a tool rewrites on every sync is replaced on every sync: only its
      // last version is worth a line of its own.
      const others = (copies[project]?.entries ?? []).filter(
        (entry) => entry.id !== saved.id && (entry.busy || !sameFiles(entry, saved)),
      );
      const entries = [{ ...saved, busy: false }, ...others].slice(0, LISTED);
      return { copies: { ...copies, [project]: { macName, entries, restored: false } } };
    }),
  drop: (project, id) =>
    set(({ copies }) => {
      const copy = copies[project];
      if (!copy) return {};
      const entries = copy.entries.filter((entry) => entry.id !== id);
      if (entries.length > 0) return { copies: { ...copies, [project]: { ...copy, entries, restored: true } } };
      const { [project]: _, ...rest } = copies;
      return { copies: rest };
    }),
  forget: (project) =>
    set(({ copies }) => {
      const { [project]: _, ...rest } = copies;
      return { copies: rest };
    }),
}));

function patch(project: string, id: string, change: Partial<ReplacedEntry>) {
  useReplacedEdits.setState(({ copies }) => {
    const copy = copies[project];
    if (!copy) return {};
    const entries = copy.entries.map((entry) => (entry.id === id ? { ...entry, ...change } : entry));
    return { copies: { ...copies, [project]: { ...copy, entries } } };
  });
}

type Done = Extract<PutBackAnswer, { status: "done" }>;

/// Has them back in the folder. Null while they are on their way already, or when
/// they aren't back, which their line then says.
export async function putBackEdits(project: string, id: string, swap = false): Promise<Done | null> {
  const entry = useReplacedEdits.getState().copies[project]?.entries.find((e) => e.id === id);
  if (!entry || entry.busy) return null;
  patch(project, id, { busy: true, problem: undefined });
  try {
    const answer = await followPutBack(project, id, swap);
    if (answer.status === "done") {
      useReplacedEdits.getState().drop(project, id);
      return answer;
    }
    const problem: PutBackProblem = answer.status === "gone" ? { kind: "gone" } : { kind: "inTheWay", answer };
    patch(project, id, { busy: false, problem });
  } catch (err) {
    patch(project, id, { busy: false, problem: { kind: "failed", reason: String(err ?? "") } });
  }
  return null;
}
