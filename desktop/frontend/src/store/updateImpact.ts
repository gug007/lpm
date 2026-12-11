import { create } from "zustand";
import { UpdateImpact } from "../../bridge/commands";
import { normalizeImpact, withActionLabels, type UpdateImpact as Impact } from "../updateImpact";
import { useAppStore } from "./app";

// What the restart an update ends in would do right now, shared by the sidebar's
// update offer and Settings so both say the same.
export const useUpdateImpactState = create<{ impact: Impact | null }>(() => ({ impact: null }));

let pending: Promise<Impact> | null = null;

/** Ask again; a question already on its way answers this one too. */
export function fetchUpdateImpact(): Promise<Impact> {
  pending ??= UpdateImpact()
    .then((raw: unknown) => {
      const impact = withActionLabels(normalizeImpact(raw), useAppStore.getState().projects);
      const shown = useUpdateImpactState.getState().impact;
      if (!shown || JSON.stringify(shown) !== JSON.stringify(impact)) {
        useUpdateImpactState.setState({ impact });
      }
      return impact;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}
