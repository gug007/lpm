import { measureEach } from "../components/measureEach";
import { compareSizes, lookIn, readDisk, readOutlook, readPicksOn, readPlaces, sizeInUse } from "../diskApi";
import { sizesOf } from "../diskGrowth";
import { afterCleaning, groupRows, sizeOrder, type DiskLook, type DiskPlace } from "../diskItems";
import { unchecked } from "../diskUnchecked";
import { NO_PICKS } from "../diskPicks";
import { errorText } from "../errorText";
import { peerLacks } from "../peer/lacks";
import { allSaved } from "./diskSaving";
import { isCleaning, UNSEEN, type DiskState, type GetDisk, type SetDisk } from "./diskState";

// Coming back to the page within this shows what it found last time.
const FRESH_MS = 10 * 60_000;

let scans = 0;
let scannedAt = 0;
let stopLooking = () => {};
let folding: ReturnType<typeof setTimeout> | undefined;

async function recall(machine: string): Promise<Pick<DiskState, "picks" | "memory">> {
  await allSaved();
  try {
    return { picks: await readPicksOn(machine), memory: "kept" };
  } catch (err) {
    return { picks: NO_PICKS, memory: peerLacks("disk_picks", err) ? "older" : "unread" };
  }
}

const lookOrSay = (machine: string, place: DiskPlace) =>
  lookIn(machine, place).catch((err: unknown): DiskLook => ({ items: [], leftAlone: unchecked(place.id, err) }));

/** The list with what was found in `place` now instead of what was there before. */
function taken(s: DiskState, place: DiskPlace, { items, leftAlone }: DiskLook): Pick<DiskState, "items" | "left" | "held"> {
  const { [place.id]: _, ...held } = s.held;
  return {
    items: [...s.items.filter((i) => i.place !== place.id), ...items.map((item) => ({ ...item, place: place.id }))],
    left: [...s.left.filter((l) => l.id !== place.id), ...(leftAlone ? [{ ...place, ...leftAlone }] : [])],
    held,
  };
}

/** Looking at the disk: all of it, or one place again. */
export const checking = (set: SetDisk, get: GetDisk) =>
  ({
    open: () => {
      clearTimeout(folding);
      set((s) => ({ pages: s.pages + 1 }));
      get().goOn();
    },

    goOn: () => {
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
      folding = setTimeout(() => set({ lastOpen: false, automaticFirst: false, asking: null }));
      set((s) => ({ pages: Math.max(0, s.pages - 1) }));
      if (get().checkedAt === null) scans += 1;
      stopLooking();
    },

    look: () => {
      const { machine, waiting } = get();
      stopLooking = measureEach<DiskLook, DiskPlace>(waiting, (place) => lookOrSay(machine, place), (place, found) => {
        set((s) => {
          const left = s.waiting.filter((p) => p !== place);
          const now = taken(s, place, found!);
          return {
            ...now,
            waiting: left,
            ...(left.length === 0 && {
              checkedAt: Date.now(),
              sizesFrom: null,
              order: sizeOrder(groupRows(now.items, s.picks)),
            }),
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

    // The list stays while the same disk is checked again; each place is renewed as
    // it's looked in.
    scan: async (machine = get().machine) => {
      if (isCleaning(get())) return;
      const scan = ++scans;
      scannedAt = Date.now();
      stopLooking();
      const before = get();
      const same = machine === before.machine;
      const sizesFrom = same ? (before.checkedAt ?? before.sizesFrom) : null;
      const { disk, outlook, picks, memory } = same ? before : UNSEEN;
      const kept = sizesFrom === null ? UNSEEN : before;
      set({
        ...UNSEEN,
        machine,
        ...{ disk, outlook, picks, memory },
        items: afterCleaning(kept.items, before.run?.results ?? {}),
        left: kept.left,
        held: kept.held,
        earlier: kept.earlier,
        order: kept.order,
        sizesFrom,
        run: null,
        asking: null,
      });
      const current = () => scan === scans && machine === get().machine;
      void readDisk(machine).then((disk) => current() && disk && set({ disk }));
      void readOutlook(machine).then((outlook) => current() && set({ outlook }));

      const remembered = recall(machine);
      const places = await readPlaces(machine).catch((err: unknown) => {
        if (current()) {
          set({
            items: [],
            left: [],
            sizesFrom: null,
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
      const isThere = (id: string | undefined) => places.some((p) => p.id === id);
      set((s) => ({
        items: s.items.filter((i) => isThere(i.place)),
        left: s.left.filter((l) => isThere(l.id)),
        toCheck: places.length,
        waiting: places,
        ...(places.length === 0 && { checkedAt: Date.now(), sizesFrom: null }),
      }));
      get().look();
    },

    show: (machine) => {
      if (machine !== get().machine) void get().scan(machine);
    },

    showLast: (machine) => {
      set({ lastOpen: true });
      get().show(machine);
    },

    showAutomatic: (machine) => {
      set({ automaticFirst: true });
      get().show(machine);
    },

    lookAgain: async (place) => {
      const { machine } = get();
      set((s) => ({ again: [...s.again, place.id] }));
      const found = await lookOrSay(machine, place);
      set((s) => {
        const at = s.again.indexOf(place.id);
        return { again: s.again.filter((_, i) => i !== at), ...(machine === s.machine && taken(s, place, found)) };
      });
      // A check that goes on weighs them at its end.
      if (machine === get().machine && get().checkedAt !== null) get().weigh();
    },
  }) satisfies Partial<DiskState>;
