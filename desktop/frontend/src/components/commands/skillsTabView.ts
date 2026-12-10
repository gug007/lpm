import { createContext, useContext } from "react";

// Which of the Skills tab's two views shows: its skills, or the MCP servers the
// agents start. The tab holds it; each view's header switches it.
export type SkillsTabView = "skills" | "mcp";

export interface SkillsTabViewState {
  view: SkillsTabView;
  setView: (view: SkillsTabView) => void;
}

export const SkillsTabViewContext = createContext<SkillsTabViewState | null>(null);

export function useSkillsTabView(): SkillsTabViewState | null {
  return useContext(SkillsTabViewContext);
}

const KEY = "lpm.skillsTab.view";

export function loadSkillsTabView(): SkillsTabView {
  try {
    return localStorage.getItem(KEY) === "mcp" ? "mcp" : "skills";
  } catch {
    return "skills";
  }
}

export function saveSkillsTabView(view: SkillsTabView) {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // Private storage: the choice lasts this session.
  }
}
