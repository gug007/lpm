import { create } from "zustand";
import type { KeptTerminal } from "../openAgents";

// The running terminals of this computer's projects that aren't open in this
// window: those the terminal host kept over a restart, before their project is
// opened again (hooks/useKeptTerminals.ts).
interface KeptTerminalsState {
  byProject: Record<string, KeptTerminal[]>;
  set: (project: string, terminals: KeptTerminal[]) => void;
}

export const useKeptTerminalsStore = create<KeptTerminalsState>((set) => ({
  byProject: {},
  set: (project, terminals) =>
    set((s) => {
      const current = s.byProject[project] ?? [];
      if (JSON.stringify(current) === JSON.stringify(terminals)) return s;
      return { byProject: { ...s.byProject, [project]: terminals } };
    }),
}));
