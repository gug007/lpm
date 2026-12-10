import { create } from "zustand";
import { saveSkillsTabView, type SkillsTabView } from "../components/commands/skillsTabView";

// Asks a project's terminal view to bring up its Skills tab: from the `/`
// menu's Manage skills row, from Save as skill with the prompt to save, or from
// the palette. The view opens the tab and clears `open`; the tab takes `draft`
// and `view` once it has mounted, since a tab added just now isn't there to
// receive them yet. It turns to its skills unless asked for its MCP servers.
interface CommandsOpenState {
  open: { project: string; seq: number } | null;
  draft: { project: string; body: string; seq: number } | null;
  view: { project: string; view: SkillsTabView; seq: number } | null;
  request: (project: string, body?: string, view?: SkillsTabView) => void;
  clearOpen: () => void;
  takeDraft: (project: string) => string | null;
  takeView: (project: string) => SkillsTabView | null;
}

let seq = 0;

export const useCommandsOpen = create<CommandsOpenState>((set, get) => ({
  open: null,
  draft: null,
  view: null,
  request: (project, body, view = "skills") => {
    seq += 1;
    saveSkillsTabView(view);
    set({
      open: { project, seq },
      view: { project, view, seq },
      ...(body !== undefined ? { draft: { project, body, seq } } : {}),
    });
  },
  clearOpen: () => set({ open: null }),
  takeDraft: (project) => {
    const draft = get().draft;
    if (!draft || draft.project !== project) return null;
    set({ draft: null });
    return draft.body;
  },
  takeView: (project) => {
    const view = get().view;
    if (!view || view.project !== project) return null;
    set({ view: null });
    return view.view;
  },
}));
