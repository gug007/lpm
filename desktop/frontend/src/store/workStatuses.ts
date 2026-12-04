import { create } from "zustand";
import { LoadWorkStatuses, SaveWorkStatuses } from "../../bridge/commands";
import type { CustomWorkStatus } from "../types";
import { isShippedWorkStatusLabel } from "../workStatus";
import { normalizeWorkStatusShortcuts, type WorkStatusShortcuts } from "../workStatusShortcuts";

/** What `statuses.json` holds: the statuses the user added, the menu order
 *  when they have dragged it, and the keys they gave statuses. */
export interface WorkStatusesConfig {
  custom: CustomWorkStatus[];
  order?: string[];
  shortcuts?: WorkStatusShortcuts;
}

/** Reads the file leniently: a row needs a non-empty label and an emoji to
 *  count, and the order keeps only strings. The host lists the shipped
 *  statuses first; those are fixed, so only the user's own are kept here. */
export function normalizeWorkStatusesConfig(raw: unknown): WorkStatusesConfig {
  const doc = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const custom = Array.isArray(doc.custom)
    ? doc.custom.flatMap((item): CustomWorkStatus[] => {
        if (!item || typeof item !== "object") return [];
        const { label, emoji, withNote } = item as Record<string, unknown>;
        if (typeof label !== "string" || !label.trim() || typeof emoji !== "string") return [];
        if (isShippedWorkStatusLabel(label)) return [];
        return [{ label: label.trim(), emoji, ...(withNote === true ? { withNote: true } : {}) }];
      })
    : [];
  const order = Array.isArray(doc.order)
    ? doc.order.filter((key): key is string => typeof key === "string")
    : undefined;
  const shortcuts = normalizeWorkStatusShortcuts(doc.shortcuts);
  return {
    custom,
    ...(order && order.length > 0 ? { order } : {}),
    ...(Object.keys(shortcuts).length > 0 ? { shortcuts } : {}),
  };
}

interface WorkStatusesState extends WorkStatusesConfig {
  hydrate: () => Promise<void>;
  // A patch without `order` or `shortcuts` leaves the stored one alone.
  update: (patch: Partial<WorkStatusesConfig>) => Promise<void>;
}

/** The user's statuses and the menu's order, kept in their own file
 *  (`~/.lpm/statuses.json`) rather than among the app settings. */
export const useWorkStatusesStore = create<WorkStatusesState>((set, get) => ({
  custom: [],
  order: undefined,
  shortcuts: undefined,

  hydrate: async () => {
    try {
      set(normalizeWorkStatusesConfig(await LoadWorkStatuses()));
    } catch {
      set({ custom: [], order: undefined, shortcuts: undefined });
    }
  },

  update: async (patch) => {
    const next: WorkStatusesConfig = {
      custom: patch.custom ?? get().custom,
      order: "order" in patch ? patch.order : get().order,
      shortcuts: "shortcuts" in patch ? patch.shortcuts : get().shortcuts,
    };
    set(next);
    await SaveWorkStatuses(next);
  },
}));

export function saveWorkStatuses(patch: Partial<WorkStatusesConfig>): Promise<void> {
  return useWorkStatusesStore.getState().update(patch);
}
