import { create } from "zustand";
import { toggled, type FileMark, type Read } from "../fileTicks";
import { writeLocalJson } from "../localJson";
import { newest, readKept, type Kept } from "./keptEntries";

// The files ticked off in each project's Changes, by its folder. They outlive a
// restart; the projects and files ticked longest ago go first.

type Reads = Readonly<Record<string, readonly Read[]>>;
interface Entry extends Kept {
  files: Reads;
}

interface FileTicksStore {
  roots: Record<string, Entry>;
  toggle: (root: string, path: string, mark: FileMark) => void;
}

const KEY = "lpm-files-viewed";
const KEPT_ROOTS = 40;
const KEPT_FILES = 400;
const KEPT_READS = 12;
const NONE: Reads = {};

export const useFileTicksStore = create<FileTicksStore>((set, get) => ({
  roots: readKept<Entry>(KEY, "files"),
  toggle: (root, path, mark) => {
    const { [root]: entry, ...others } = get().roots;
    const { [path]: reads = [], ...rest } = entry?.files ?? NONE;
    const next = toggled(reads, mark).slice(-KEPT_READS);
    const files = Object.fromEntries(Object.entries(rest).slice(-(KEPT_FILES - 1)));
    if (next.length > 0) files[path] = next;
    const roots = newest(others, KEPT_ROOTS - 1);
    if (Object.keys(files).length > 0) roots[root] = { at: Date.now(), files };
    writeLocalJson(KEY, roots);
    set({ roots });
  },
}));

export const useFileReads = (root: string): Reads => useFileTicksStore((s) => s.roots[root]?.files ?? NONE);
