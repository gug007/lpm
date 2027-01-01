import { cleanItem, noteCleaned, readDisk, readOutlook, resetItem } from "../diskApi";
import { isSimulator, keepsTick } from "../diskGroups";
import { takenSoFar } from "../diskHistory";
import { afterCleaning, cleaningPlan, groupRows } from "../diskItems";
import { isTicked } from "../diskPicks";
import { useDiskOthers } from "./diskOthers";
import { saveNote } from "./diskSaving";
import { isCleaning, UNSEEN, type DiskState, type GetDisk, type SetDisk } from "./diskState";

/** Deleting: what is ticked, or only some of it. */
export const cleaning = (set: SetDisk, get: GetDisk) =>
  ({
    ask: (about) => set({ asking: about }),

    clean: async (emptied = false, once = []) => {
      const { machine, items, picks, order, checkedAt, run } = get();
      if (run || checkedAt === null) return;
      const plan = cleaningPlan(groupRows(items, picks, order));
      // Right away: lpm may close halfway, and would go on cleaning them by itself.
      for (const id of once) get().pick(id, false);
      await get().cleanThese(machine, plan, emptied);
    },

    cleanThese: async (machine, plan, emptied = false) => {
      if (isCleaning(get()) || plan.length === 0) return;
      if (get().run) get().finish();
      // The page turns to that computer, too, and checks it once this is over.
      if (machine !== get().machine) set({ ...UNSEEN, machine });
      const startedAt = Math.floor(Date.now() / 1000);
      set({ run: { plan, results: {}, stopping: false, over: false, freeBefore: get().disk?.free ?? null } });
      for (const item of plan) {
        if (get().run?.stopping) break;
        const isEmptied = emptied && isSimulator(item.group);
        const done = await (isEmptied ? resetItem : cleanItem)(machine, item);
        set((s) => ({ run: s.run && { ...s.run, results: { ...s.run.results, [item.id]: done } } }));
        // As it goes, so it's there when lpm closes halfway. An older lpm keeps none.
        const taken = takenSoFar(plan, get().run?.results ?? {});
        if (done.freed > 0) saveNote(() => noteCleaned(machine, startedAt, taken));
        // Another by its name, later, starts unticked.
        if (!done.problem && !keepsTick(item.group) && isTicked(item, get().picks)) get().pick(item.group, false, [item]);
      }
      useDiskOthers.getState().forget();
      const [after, outlook] = await Promise.all([readDisk(machine), readOutlook(machine)]);
      set((s) => ({ disk: after ?? s.disk, outlook, run: s.run && { ...s.run, over: true } }));
    },

    stop: () => set((s) => ({ run: s.run && { ...s.run, stopping: true } })),

    finish: () => {
      const { run, items } = get();
      if (!run?.over) return;
      set({ run: null, items: afterCleaning(items, run.results) });
      // It may have started before all was checked.
      if (get().pages > 0 && get().checkedAt === null) get().goOn();
    },

    watch: () => {
      set((s) => ({ watched: s.watched + 1 }));
      return () => set((s) => ({ watched: Math.max(0, s.watched - 1) }));
    },
  }) satisfies Partial<DiskState>;
