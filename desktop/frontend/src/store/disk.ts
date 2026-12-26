import { create } from "zustand";
import { measureEach } from "../components/measureEach";
import {
  addFolderOn,
  cleanItem,
  compareSizes,
  forgetFolderOn,
  keepPlaceOn,
  lookIn,
  noteCleaned,
  readDisk,
  readOutlook,
  readPicksOn,
  readPlaces,
  resetItem,
  resetPicksOn,
  savePickOn,
  sizeInUse,
} from "../diskApi";
import { isSimulator, keepsTick, type DiskGroupId } from "../diskGroups";
import { sizesOf, type Earlier } from "../diskGrowth";
import { takenSoFar } from "../diskHistory";
import {
  afterCleaning,
  cleaningPlan,
  groupRows,
  KEPT,
  keepPlace,
  UNCHECKED,
  type DiskCleaned,
  type DiskItem,
  type DiskLook,
  type DiskPlace,
  type LeftAlone,
} from "../diskItems";
import type { DiskOutlook } from "../diskOutlook";
import { applyPick, changeOf, NO_PICKS, type DiskPicks } from "../diskPicks";
import type { DiskSpace } from "../diskSpace";
import { errorText } from "../errorText";
import { toast } from "../notifications/toast";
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

// Whether that computer remembers the ticks: an older lpm there doesn't, and one
// that can't read them any more won't clean by itself until they are reset.
export type PickMemory = "kept" | "older" | "unread";

interface DiskState {
  // "" for this computer, else a paired one's slug.
  machine: string;
  disk: DiskSpace | null;
  outlook: DiskOutlook | null;
  items: DiskItem[];
  left: LeftAlone[];
  // What could go in the places in use, by place, once nothing uses them.
  held: Record<string, number>;
  // What someone ticked or unticked, now or earlier; the rest is as lpm picks it.
  picks: DiskPicks;
  memory: PickMemory;
  toCheck: number;
  // The places not looked in yet; empty until they are known, too.
  waiting: DiskPlace[];
  // What each item took before today, once a check is done.
  earlier: Earlier;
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
  // Turns to another computer, if it isn't that one already.
  show: (machine: string) => void;
  // Ticks `items` of one group, or all of it.
  pick: (group: DiskGroupId, on: boolean, items?: readonly DiskItem[]) => void;
  reset: () => void;
  // `emptied` keeps the ticked simulators and only empties them.
  clean: (emptied?: boolean) => Promise<void>;
  stop: () => void;
  finish: () => void;
  showLast: (machine: string) => void;
  // Never clean a place again, or allow it again.
  keep: (place: DiskPlace) => Promise<void>;
  allow: (place: DiskPlace) => Promise<void>;
  // Look in one place again, as something changed there.
  lookAgain: (place: DiskPlace) => Promise<void>;
  // List a folder on that computer, or don't any more.
  addFolder: (path: string) => Promise<void>;
  forgetFolder: (place: string) => Promise<void>;
}

let scans = 0;
let scannedAt = 0;
let stopLooking = () => {};
let folding: ReturnType<typeof setTimeout> | undefined;
// One after another, so the last tick or note is the one that stays.
let saving = Promise.resolve();

function save(work: () => Promise<void>) {
  saving = saving
    .then(work)
    .catch((err: unknown) => void toast.error(`Couldn't remember what you ticked: ${errorText(err)}`, { id: "disk-picks" }));
}

async function recall(machine: string): Promise<Pick<DiskState, "picks" | "memory">> {
  await saving;
  try {
    return { picks: await readPicksOn(machine), memory: "kept" };
  } catch (err) {
    return { picks: NO_PICKS, memory: peerLacks("disk_picks", err) ? "older" : "unread" };
  }
}

// A project's leftover worktrees have a place of their own.
const WORKTREES = "worktrees/";
const placeOf = (item: DiskItem) => (item.group === "worktrees" ? WORKTREES + item.project : keepPlace(item));
const belongsTo = (place: string) => (item: DiskItem) => placeOf(item) === place || item.id === place;

export const isCleaning = (s: Pick<DiskState, "run">) => !!s.run && !s.run.over;

export const useDisk = create<DiskState>((set, get) => ({
  machine: "",
  disk: null,
  outlook: null,
  items: [],
  left: [],
  held: {},
  picks: NO_PICKS,
  memory: "kept",
  toCheck: 0,
  waiting: [],
  earlier: {},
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
      if (get().checkedAt === null) return;
      get().weigh();
      const scan = scans;
      // An older lpm there keeps no sizes.
      void compareSizes(machine, sizesOf(get().items))
        .then((earlier) => scan === scans && set({ earlier }))
        .catch(() => {});
    });
  },

  // Last, as nobody can clean these now.
  weigh: () => {
    stopLooking();
    const { machine, left, held } = get();
    const inUse = left.filter((l) => l.inUse && held[l.id] === undefined).map((l) => l.id);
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
      outlook: same ? get().outlook : null,
      items: [],
      left: [],
      held: {},
      ...(!same && { picks: NO_PICKS, memory: "kept" as const }),
      toCheck: 0,
      waiting: [],
      earlier: {},
      checkedAt: null,
      error: null,
      run: null,
    });
    const current = () => scan === scans;
    void readDisk(machine).then((disk) => current() && disk && set({ disk }));
    void readOutlook(machine).then((outlook) => current() && set({ outlook }));

    const remembered = recall(machine);
    const places = await readPlaces(machine).catch((err: unknown) => {
      if (current()) {
        set({
          error: peerLacks("disk_places", err)
            ? "Update lpm on that computer to clean it up from here."
            : `Couldn't look at the disk: ${errorText(err)}`,
        });
      }
      return null;
    });
    if (!places) return;
    const ticks = await remembered;
    if (!current()) return;

    // An older lpm there keeps none, so the ones from this visit stay.
    set(ticks.memory === "older" ? { memory: "older" } : ticks);
    set({ toCheck: places.length, waiting: places, ...(places.length === 0 && { checkedAt: Date.now() }) });
    get().look();
  },

  show: (machine) => {
    if (machine !== get().machine) void get().scan(machine);
  },

  showLast: (machine) => {
    set({ lastOpen: true });
    get().show(machine);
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
    if (machine !== get().machine) return;
    await get().lookAgain(place);
    if (!place.id.startsWith("project/")) return;
    const beside = place.id.replace("project/", WORKTREES);
    const trees = (await readPlaces(machine).catch(() => [])).find((p) => p.id === beside);
    if (trees && machine === get().machine) await get().lookAgain(trees);
  },

  lookAgain: async (place) => {
    const { machine } = get();
    const { items, leftAlone } = await lookIn(machine, place).catch((): DiskLook => ({ items: [], leftAlone: UNCHECKED }));
    if (machine !== get().machine) return;
    set((s) => ({
      items: [...s.items.filter((i) => !belongsTo(place.id)(i)), ...items],
      left: [
        ...s.left.filter((l) => l.id !== place.id),
        ...(leftAlone ? [{ id: place.id, name: place.name, ...leftAlone }] : []),
      ],
    }));
    // A check that goes on weighs them at its end.
    if (get().checkedAt !== null) get().weigh();
  },

  addFolder: async (path) => {
    const { machine } = get();
    const place = await addFolderOn(machine, path);
    if (machine === get().machine) await get().lookAgain(place);
  },

  forgetFolder: async (place) => {
    const { machine } = get();
    await forgetFolderOn(machine, place);
    if (machine !== get().machine) return;
    set((s) => ({
      items: s.items.filter((i) => i.id !== place),
      left: s.left.filter((l) => l.id !== place),
    }));
  },

  pick: (group, on, items) => {
    const { machine, picks, memory } = get();
    const own = items ?? get().items.filter((i) => i.group === group && !i.busy);
    const change = changeOf(group, own, on, picks, !items);
    set({ picks: applyPick(picks, change, Date.now()) });
    if (memory === "kept") save(() => savePickOn(machine, change));
  },

  reset: () => {
    const { machine, memory } = get();
    set({ picks: NO_PICKS, memory: memory === "older" ? "older" : "kept" });
    if (memory !== "older") save(() => resetPicksOn(machine));
  },

  clean: async (emptied = false) => {
    const { machine, items, picks, checkedAt, disk, run } = get();
    const plan = cleaningPlan(groupRows(items, picks));
    if (run || checkedAt === null || plan.length === 0) return;
    const startedAt = Math.floor(Date.now() / 1000);
    set({ run: { plan, results: {}, stopping: false, over: false, freeBefore: disk?.free ?? null } });
    for (const item of plan) {
      if (get().run?.stopping) break;
      const done = await (emptied && isSimulator(item.group) ? resetItem : cleanItem)(machine, item);
      set((s) => ({ run: s.run && { ...s.run, results: { ...s.run.results, [item.id]: done } } }));
      // As it goes, so it's there when lpm closes halfway. An older lpm keeps none.
      const taken = takenSoFar(plan, get().run?.results ?? {});
      if (done.freed > 0) saving = saving.then(() => noteCleaned(machine, startedAt, taken)).catch(() => {});
      // Another by its name, later, starts unticked.
      if (!done.problem && !keepsTick(item.group)) get().pick(item.group, false, [item]);
    }
    useDiskOthers.getState().forget();
    const [after, outlook] = await Promise.all([readDisk(machine), readOutlook(machine)]);
    set((s) => ({ disk: after ?? s.disk, outlook, run: s.run && { ...s.run, over: true } }));
  },

  stop: () => set((s) => ({ run: s.run && { ...s.run, stopping: true } })),

  finish: () => set((s) => (s.run?.over ? { run: null, items: afterCleaning(s.items, s.run.results) } : s)),
}));
