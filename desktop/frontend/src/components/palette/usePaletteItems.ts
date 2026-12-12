import { useEffect, useMemo, useState } from "react";
import { projectHotkeyLabel } from "../../hooks/useSidebarProjectKeys";
import { actionActs, commandActs, projectActs, serviceActs, settingActs, skillActs, tabActs, todoActs } from "../../palette/acts";
import { actionItems } from "../../palette/sources/actions";
import { commandItems } from "../../palette/sources/commands";
import { projectItems } from "../../palette/sources/projects";
import { serviceItems } from "../../palette/sources/services";
import { settingItems } from "../../palette/sources/settings";
import { skillItems } from "../../palette/sources/skills";
import { tabItems } from "../../palette/sources/tabs";
import { todoItems } from "../../palette/sources/todos";
import type { PaletteItem } from "../../palette/types";
import { peerSlugOf } from "../../peer/markers";
import { buildSearchEntries } from "../../settings-registry";
import { useAppStore } from "../../store/app";
import { useComposerStore } from "../../store/composer";
import { useGlobalAgentStatus } from "../../store/globalAgentStatus";
import { useLpmCommandLists } from "../../store/lpmCommands";
import { listedProjects } from "../../store/openedArchive";
import { useSettingsStore } from "../../store/settings";
import { useTerminalTargets } from "../../store/terminalTargets";
import { useTerminalTitles } from "../../store/terminalTitles";
import { initTodos, useTodos } from "../../store/todos";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import { displayNameForProjectName } from "../ProjectNameDisplay";

// Everything the palette can reach, read from the stores the rest of the app
// already keeps. Mounted only while the palette is up, so none of it is
// watched the rest of the time.
export function usePaletteItems(): { items: PaletteItem[]; projects: ReturnType<typeof listedProjects> } {
  const allProjects = useAppStore((s) => s.projects);
  const selected = useAppStore((s) => (s.view === "projects" ? s.selected : null));
  const recent = useAppStore((s) => s.mruProjects);
  const projects = useMemo(() => listedProjects(allProjects), [allProjects]);
  const targets = useTerminalTargets((s) => s.byProject);
  const titles = useTerminalTitles((s) => s.byProject);
  const globalEntries = useGlobalAgentStatus((s) => s.entries);
  const todos = useTodos((s) => s.items);
  const experimentalTTS = useSettingsStore((s) => !!s.experimentalTTS);
  const skillLists = useLpmCommandLists(selected ?? GLOBAL_TERMINALS_KEY);
  const hotkeys = useSettingsStore((s) => s.hotkeys);
  const frontTab = useComposerStore((s) => (selected ? (s.active[selected] ?? null) : null));
  const [now] = useState(Date.now);
  useEffect(() => void initTodos(), []);

  const tabs = useMemo(
    () =>
      tabItems(
        { projects, targets, titles, global: { key: GLOBAL_TERMINALS_KEY, entries: globalEntries }, now },
        tabActs,
      ),
    [projects, targets, titles, globalEntries, now],
  );
  const projectRows = useMemo(() => projectItems(projects, selected, recent, projectActs), [projects, selected, recent]);
  const services = useMemo(() => serviceItems(projects, selected, serviceActs), [projects, selected]);
  const actions = useMemo(() => actionItems(projects, selected, actionActs), [projects, selected]);
  const skills = useMemo(() => skillItems(skillLists, selected, skillActs), [skillLists, selected]);
  const todoRows = useMemo(() => todoItems(todos, projects, todoActs), [todos, projects]);
  const settings = useMemo(
    () => settingItems(buildSearchEntries({ experimentalTTS }), settingActs),
    [experimentalTTS],
  );
  const duplicateShortcut = projectHotkeyLabel(hotkeys, "duplicateProject");
  // Shared as the tab menu shares it: a terminal tab, of a project on this computer.
  const shareTab = useMemo(() => {
    if (!selected || !frontTab || peerSlugOf(selected)) return null;
    const tab = targets[selected]?.find((t) => t.id === frontTab);
    return tab ? { id: tab.id, label: titles[selected]?.[tab.id] || tab.label } : null;
  }, [selected, frontTab, targets, titles]);
  const commands = useMemo(
    () =>
      commandItems(
        selected
          ? {
              name: selected,
              label: displayNameForProjectName(selected, projects),
              duplicateShortcut,
              tab: shareTab,
            }
          : null,
        commandActs,
      ),
    [selected, projects, duplicateShortcut, shareTab],
  );

  const items = useMemo(
    () => [...tabs, ...projectRows, ...services, ...actions, ...commands, ...skills, ...todoRows, ...settings],
    [tabs, projectRows, services, actions, commands, skills, todoRows, settings],
  );
  return { items, projects };
}
