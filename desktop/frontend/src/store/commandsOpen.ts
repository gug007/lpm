import { create } from "zustand";
import type { CommandRef } from "../lpmCommands";
import { saveSkillsTabView, type SkillsTabView } from "../components/commands/skillsTabView";

// Asks a project's terminal view to bring up its Skills tab: from the `/`
// menu's Manage skills row, from Save as skill with the prompt to save, or from
// the palette. The view opens the tab and clears `open`; the tab takes `draft`,
// `skill` and `view` once it has mounted, since a tab added just now isn't there to
// receive them yet. It turns to its skills unless asked for its MCP servers.
interface Asks {
  draft: string;
  // A saved skill to show there.
  skill: CommandRef;
  view: SkillsTabView;
}

type Pending = { [K in keyof Asks]: { project: string; value: Asks[K]; seq: number } | null };

interface CommandsOpenState extends Pending {
  open: { project: string; seq: number } | null;
  request: (project: string, body?: string, view?: SkillsTabView) => void;
  requestSkill: (project: string, skill: CommandRef) => void;
  clearOpen: () => void;
  take: <K extends keyof Asks>(key: K, project: string) => Asks[K] | null;
}

let seq = 0;

export const useCommandsOpen = create<CommandsOpenState>((set, get) => ({
  open: null,
  draft: null,
  skill: null,
  view: null,
  request: (project, body, view = "skills") => {
    seq += 1;
    saveSkillsTabView(view);
    set({
      open: { project, seq },
      view: { project, value: view, seq },
      ...(body !== undefined ? { draft: { project, value: body, seq } } : {}),
    });
  },
  requestSkill: (project, skill) => {
    get().request(project);
    set({ skill: { project, value: skill, seq } });
  },
  clearOpen: () => set({ open: null }),
  take: (key, project) => {
    const asked: Pending[typeof key] = get()[key];
    if (asked?.project !== project) return null;
    set({ [key]: null });
    return asked.value;
  },
}));
