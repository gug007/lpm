import { create } from "zustand";
import {
  readLargest,
  readOtherParts,
  readOthers,
  sizeOfOther,
  type BigFolder,
  type OtherLine,
  type OtherPart,
} from "../diskApi";
import { formatDisk } from "../formatDisk";
import { peerLacks } from "../peer/lacks";

// Measuring all of it reads much of the disk, so a list this young is shown again.
const FRESH_MS = 10 * 60_000;
// Its parts come with their sizes, and are said beside its name.
export const DOCKER = "docker";
// Exactly what its parts take together, so those are not read a second time for it.
const PROJECTS = "projects";

// Undefined until it's measured, null when it can't be.
type Size = { bytes?: number | null };
export type Other = OtherLine & Size;
export type Part = Omit<OtherPart, "bytes"> & Size;

interface DiskOthersState {
  machine: string;
  // Null until it's known what there is.
  others: Other[] | null;
  failed: boolean;
  // What the unfolded lines are made of, by line; null when that can't be told.
  parts: Record<string, Part[] | null>;
  unfolded: readonly string[];
  // The biggest folders in the rest, once someone asked; "older" when that
  // computer's lpm can't tell.
  largest: BigFolder[] | "looking" | "older" | "failed" | null;
  measure: (machine: string) => Promise<void>;
  unfold: (id: string, open: boolean) => void;
  lookFurther: (machine: string) => Promise<void>;
  stop: () => void;
  // A cleanup changed what they take.
  forget: () => void;
}

export const sizeText = ({ bytes }: Size) =>
  bytes === undefined ? "Measuring…" : bytes === null ? "Couldn't be read" : formatDisk(bytes);

let runs = 0;
let isMeasuring = false;
let startedAt = 0;

const sized = <T extends { id: string } & Size>(all: readonly T[], id: string, bytes: number | null) =>
  all.map((one) => (one.id === id ? { ...one, bytes } : one));

/** Null unless every one of `parts` was measured. */
const sum = (parts: Part[] | null | undefined) =>
  parts?.reduce<number | null>((all, { bytes }) => (all === null || bytes == null ? null : all + bytes), 0) ?? null;

/** What else fills the disk, measured while someone looks at the list. */
export const useDiskOthers = create<DiskOthersState>((set, get) => {
  const readParts = async (machine: string, id: string) => {
    const found = await readOtherParts(machine, id).catch(() => null);
    const parts = found && found.map((part): Part => ({ ...part, bytes: part.bytes ?? undefined }));
    if (machine === get().machine && get().parts[id] === undefined) set((s) => ({ parts: { ...s.parts, [id]: parts } }));
  };

  // The next thing to measure: what is unfolded, as someone waits for that, then the
  // lines.
  const next = (): { line: string; id: string } | null => {
    const { others, parts, unfolded } = get();
    for (const line of unfolded) {
      const part = parts[line]?.find((p) => p.bytes === undefined);
      if (part) return { line, id: part.id };
    }
    const line = others?.find((o) => o.bytes === undefined);
    return line ? { line: line.id, id: line.id } : null;
  };

  return {
    machine: "",
    others: null,
    failed: false,
    parts: {},
    unfolded: [],
    largest: null,

    measure: async (machine) => {
      const run = ++runs;
      const current = () => run === runs;
      isMeasuring = true;
      const known = get().machine === machine && Date.now() - startedAt < FRESH_MS;
      if (!known || !get().others) {
        startedAt = Date.now();
        const unfolded = get().machine === machine ? get().unfolded : [];
        set({ machine, others: null, failed: false, parts: {}, unfolded, largest: null });
        const others = await readOthers(machine).catch(() => null);
        if (!current()) return;
        set({ others, failed: !others });
        for (const { id } of others?.filter((o) => o.parts && (o.id === DOCKER || unfolded.includes(o.id))) ?? []) {
          void readParts(machine, id);
        }
      }
      // One at a time: they are big, and share one disk.
      for (;;) {
        const one = next();
        if (!one) break;
        const size = (one.id === PROJECTS ? sum(get().parts[PROJECTS]) : null) ?? (await sizeOfOther(machine, one.id).catch(() => null));
        if (!current()) return;
        set((s) => {
          if (one.line === one.id) return { others: s.others && sized(s.others, one.id, size) };
          const parts = s.parts[one.line];
          return { parts: { ...s.parts, [one.line]: parts ? sized(parts, one.id, size) : null } };
        });
      }
      isMeasuring = false;
    },

    unfold: (id, open) => {
      set((s) => ({ unfolded: [...(open ? [id] : []), ...s.unfolded.filter((one) => one !== id)] }));
      if (!open) return;
      const { machine, parts } = get();
      const known = parts[id] ? Promise.resolve() : readParts(machine, id);
      // What is being measured goes on; these come next.
      void known.then(() => {
        if (!isMeasuring && machine === get().machine) void get().measure(machine);
      });
    },

    lookFurther: async (machine) => {
      if (get().largest === "looking") return;
      set({ largest: "looking" });
      const largest = await readLargest(machine).catch((err: unknown) =>
        peerLacks("disk_largest", err) ? "older" : "failed",
      );
      // It goes on while the list is folded, but not for another computer.
      if (get().machine === machine && get().largest === "looking") set({ largest });
    },

    stop: () => {
      runs += 1;
      isMeasuring = false;
    },

    forget: () => {
      runs += 1;
      isMeasuring = false;
      set({ others: null, parts: {}, largest: null });
    },
  };
});
