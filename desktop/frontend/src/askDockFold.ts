import { create } from "zustand";
import { readLocalJson, writeLocalJson } from "./localJson";

const KEY = "lpm-sidebar-ask-dock-folded";

interface AskDockFold {
  folded: boolean;
  setFolded: (folded: boolean) => void;
}

/** Whether the questions docked at the ends of the project list are kept to one
 *  line each. */
export const useAskDockFold = create<AskDockFold>((set) => ({
  folded: readLocalJson(KEY, (value) => (typeof value === "boolean" ? value : undefined), false),
  setFolded: (folded) => {
    writeLocalJson(KEY, folded);
    set({ folded });
  },
}));
