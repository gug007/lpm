import { create } from "zustand";

// "Use My Chrome" on a sign-in request, before Chrome has the lpm extension:
// the project's Browser & sign-ins page opens on the steps to add it.
interface ChromeSetupState {
  /** The project whose page should open on them. */
  project: string;
  ask: (project: string) => void;
  done: () => void;
}

export const useChromeSetup = create<ChromeSetupState>((set) => ({
  project: "",
  ask: (project) => set({ project }),
  done: () => set({ project: "" }),
}));
