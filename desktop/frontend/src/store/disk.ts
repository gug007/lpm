import { create } from "zustand";
import { measureEach } from "../components/measureEach";
import { cleanItem, keepPlaceOn, lookIn, readDisk, readPlaces, sizeInUse } from "../diskApi";
import {
  afterCleaning,
  cleaningPlan,
  groupRows,
  isProjectPlace,
  KEPT,
  keepPlace,
  UNCHECKED,
  type DiskCleaned,
  type DiskItem,
  type DiskLook,
  type DiskPlace,
  type LeftAlone,
  type Picked,
} from "../diskItems";
import type { DiskSpace } from "../diskSpace";
import { peerLacks } from "../peer/lacks";
import { useDiskOthers } from "./diskOthers";

// Coming back to the page within this shows what it found last time.
const FRESH_MS = 10 * 60_000;

export interface CleanRun {
  plan: DiskItem[];
  results: Record<string, DiskCleaned>;
  stopping: boolean;
  over: boolean;
  freeBefore: number | null;
}

interface DiskState {
  // "" for this computer, else a paired one's slug.
  machine: string;
  disk: DiskSpace | null;
  items: DiskItem[];
  left: LeftAlone[];
  // What could go in the projects in use, by place, once nothing uses them.
  held: Record<string, number>;
  // The rows someone ticked or unticked; the rest are as lpm picked them.
  picked: Picked;
  toCheck: number;
  // The places not looked in yet; empty until they are known, too.
  waiting: DiskPlace[];
  checkedAt: number | null;
  error: string | null;
  // Whether what the last automatic cleanup deleted is unfolded, until the page closes.
  lastOpen: boolean;
  // Outlives the page, so leaving it doesn't stop a cleanup.
  run: CleanRun | null;
  open: () => void;
  leave: () => void;
  look: () => void;
  weigh: () => void;
  scan: (machine?: string) => Promise<void>;
  pick: (ids: readonly string[], on: boolean) => void;
  clean: () => Promise<void>;
  stop: () => void;
  finish: () => void;
  showLast: (machine: string) => void;
  // Never clean a place again, or allow it again.
  keep: (place: DiskPlace) => Promise<void>;
  allow: (place: DiskPlace) => Promise<void>;
}

let scans = 0;
let scannedAt = 0;
let stopLooking = () => {};
let folding: ReturnType<typeof setTimeout> | undefined;

export const isCleaning = (s: Pick<DiskState, "run">) => !!s.run && !s.run.over;

export const useDisk = create<DiskState>((set, get) => ({
  machine: "",
  disk: null,
  items: [],
  left: [],
  held: {},
  picked: {},
  toCheck: 0,
  waiting: [],
  checkedAt: null,
  error: null,
  lastOpen: false,
  run: null,

  open: () => {
    clearTimeout(folding);
    const { run, checkedAt, waiting } = get();
    if (run) return;
    const isFresh = Date.now() - (checkedAt ?? scannedAt) < FRESH_MS;
    if (isFresh && waiting.length > 0) get().look();
    else if (!isFresh || checkedAt === null) void get().scan();
    else get().weigh();
  },

  // Nobody is waiting for the rest of a check, and it reads the whole disk.
  leave: () => {
    // Not at once: React's strict mode closes and opens a page it just opened.
    folding = setTimeout(() => set({ lastOpen: false }));
    if (get().checkedAt === null) scans += 1;
    stopLooking();
  },

  look: () => {
    const { machine, waiting } = get();
    const look = (place: DiskPlace) => lookIn(machine, place);
    stopLooking = measureEach<DiskLook, DiskPlace>(waiting, look, (place, found) => {
      const why = found ? found.leftAlone : UNCHECKED;
      set((s) => {
        const left = s.waiting.filter((p) => p !== place);
        return {
          waiting: left,
          checkedAt: left.length === 0 ? Date.now() : null,
          items: found ? [...s.items, ...found.items] : s.items,
          left: why ? [...s.left, { ...place, ...why }] : s.left,
        };
      });
      if (get().checkedAt !== null) get().weigh();
    });
  },

  // Last, as nobody can clean these now.
  weigh: () => {
    const { machine, left, held } = get();
    const inUse = left.filter((l) => l.inUse && isProjectPlace(l.id) && held[l.id] === undefined).map((l) => l.id);
    stopLooking = measureEach<number>(inUse, (id) => sizeInUse(machine, id), (id, bytes) => {
      set((s) => ({ held: { ...s.held, [id]: bytes ?? 0 } }));
    });
  },

  scan: async (machine = get().machine) => {
    if (isCleaning(get())) return;
    const scan = ++scans;
    scannedAt = Date.now();
    stopLooking();
    const same = machine === get().machine;
    set({
      machine,
      disk: same ? get().disk : null,
      items: [],
      left: [],
      held: {},
      picked: {},
      toCheck: 0,
      waiting: [],
      checkedAt: null,
      error: null,
      run: null,
    });
    const current = () => scan === scans;
    void readDisk(machine).then((disk) => current() && disk && set({ disk }));

    const places = await readPlaces(machine).catch((err: unknown) => {
      if (current()) {
        set({
          error: peerLacks("disk_places", err)
            ? "Update lpm on that computer to clean it up from here."
            : `Couldn't look at the disk: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
      return null;
    });
    if (!places || !current()) return;

    set({ toCheck: places.length, waiting: places, ...(places.length === 0 && { checkedAt: Date.now() }) });
    get().look();
  },

  showLast: (machine) => {
    set({ lastOpen: true });
    if (machine !== get().machine) void get().scan(machine);
  },

  keep: async (place) => {
    const { machine } = get();
    await keepPlaceOn(machine, place.id, true);
    if (machine !== get().machine) return;
    set((s) => ({
      items: s.items.filter((i) => keepPlace(i) !== place.id),
      left: [...s.left.filter((l) => l.id !== place.id), { ...place, ...KEPT }],
    }));
  },

  allow: async (place) => {
    const { machine } = get();
    await keepPlaceOn(machine, place.id, false);
    const { items, leftAlone } = await lookIn(machine, place).catch((): DiskLook => ({ items: [], leftAlone: UNCHECKED }));
    if (machine !== get().machine) return;
    set((s) => ({
      items: [...s.items.filter((i) => keepPlace(i) !== place.id), ...items],
      left: [
        ...s.left.filter((l) => l.id !== place.id),
        ...(leftAlone ? [{ id: place.id, name: place.name, ...leftAlone }] : []),
      ],
    }));
    get().weigh();
  },

  pick: (ids, on) => set((s) => ({ picked: { ...s.picked, ...Object.fromEntries(ids.map((id) => [id, on])) } })),

  clean: async () => {
    const { machine, items, picked, checkedAt, disk, run } = get();
    const plan = cleaningPlan(groupRows(items, picked));
    if (run || checkedAt === null || plan.length === 0) return;
    set({ run: { plan, results: {}, stopping: false, over: false, freeBefore: disk?.free ?? null } });
    for (const item of plan) {
      if (get().run?.stopping) break;
      const done = await cleanItem(machine, item);
      set((s) => ({ run: s.run && { ...s.run, results: { ...s.run.results, [item.id]: done } } }));
    }
    useDiskOthers.getState().forget();
    const after = await readDisk(machine);
    set((s) => ({ disk: after ?? s.disk, run: s.run && { ...s.run, over: true } }));
  },

  stop: () => set((s) => ({ run: s.run && { ...s.run, stopping: true } })),

  finish: () =>
    set((s) => (s.run?.over ? { run: null, picked: {}, items: afterCleaning(s.items, s.run.results) } : s)),
}));
