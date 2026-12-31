import { addFolderOn, forgetFolderOn, keepPlaceOn, readPlaces, resetPicksOn, saveAgeOn, savePickOn } from "../diskApi";
import { forgetAlways } from "../diskAlways";
import { KEPT, keepPlace } from "../diskItems";
import { applyPick, changeOf, withoutPicks } from "../diskPicks";
import { saveTick } from "./diskSaving";
import type { DiskState, GetDisk, SetDisk } from "./diskState";

// A project's leftover worktrees have a place of their own.
const WORKTREES = "worktrees/";

/** What someone says about what's listed: which of it goes, and what never does. */
export const choices = (set: SetDisk, get: GetDisk) =>
  ({
    pick: (group, on, items) => {
      const { machine, picks, memory } = get();
      const own = items ?? get().items.filter((i) => i.group === group && !i.busy);
      const change = changeOf(group, own, on, picks, !items);
      set({ picks: applyPick(picks, change, Date.now()) });
      if (!on && !items) forgetAlways(machine, group);
      if (memory === "kept") saveTick(() => savePickOn(machine, change));
    },

    pickAge: (item, days) => {
      const { machine, picks, memory } = get();
      set({ picks: { ...picks, ages: { ...picks.ages, [item.id]: days } } });
      if (memory === "kept") saveTick(() => saveAgeOn(machine, item.id, days));
    },

    reset: () => {
      const { machine, memory, picks } = get();
      set({ picks: withoutPicks(picks), memory: memory === "older" ? "older" : "kept" });
      if (memory !== "older") saveTick(() => resetPicksOn(machine));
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
  }) satisfies Partial<DiskState>;
