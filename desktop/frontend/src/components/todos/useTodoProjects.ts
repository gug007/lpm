import { useMemo } from "react";
import { useAppStore } from "../../store/app";
import { INBOX } from "../../todos";
import { displayNameForProjectName } from "../ProjectNameDisplay";

export interface TodoProjectOption {
  name: string;
  label: string;
}

// What the options depend on, as one string: the project list changes on every
// status refresh, but names, labels and copies rarely do.
const listKey = (s: ReturnType<typeof useAppStore.getState>) =>
  s.projects.map((p) => `${p.name}\u0000${p.label ?? ""}\u0000${p.parentName ?? ""}\u0000${p.archived ? 1 : 0}`).join("\u0001");

// The projects a to-do can be for, in sidebar order, named the way the sidebar
// names them; `label` names any project, the Inbox and a removed one too.
export function useTodoProjects(): { options: TodoProjectOption[]; label: (name: string) => string } {
  const key = useAppStore(listKey);
  return useMemo(() => {
    const projects = useAppStore.getState().projects;
    const options = projects
      .filter((p) => !p.archived)
      .map((p) => ({ name: p.name, label: displayNameForProjectName(p.name, projects) }));
    const label = (name: string) => (name === "" ? INBOX : displayNameForProjectName(name, projects));
    return { options, label };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
