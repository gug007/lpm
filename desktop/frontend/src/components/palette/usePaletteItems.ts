import { useEffect, useMemo, useState } from "react";
import { projectHotkeyLabel } from "../../hooks/useSidebarProjectKeys";
import { actionActs, archivedActs, commandActs, gitActs, projectActs, serviceActs, settingActs, skillActs, tabActs, terminalActs, todoActs } from "../../palette/acts";
import { actionItems } from "../../palette/sources/actions";
import { archivedItems } from "../../palette/sources/archived";
import { commandItems } from "../../palette/sources/commands";
import { gitItems } from "../../palette/sources/git";
import { projectItems } from "../../palette/sources/projects";
import { serviceItems } from "../../palette/sources/services";
import { settingItems } from "../../palette/sources/settings";
import { skillItems } from "../../palette/sources/skills";
import { tabItems } from "../../palette/sources/tabs";
import { newTerminalItems } from "../../palette/sources/terminals";
import { todoItems } from "../../palette/sources/todos";
import { whereDetail, type Machines } from "../../palette/sources/where";
import type { PaletteItem } from "../../palette/types";
import { peerSlugOf } from "../../peer/markers";
import { buildSearchEntries } from "../../settings-registry";
import { useAppStore } from "../../store/app";
import { useAgentProblems } from "../../store/agentProblems";
import { useComposerStore } from "../../store/composer";
import { useGlobalAgentStatus } from "../../store/globalAgentStatus";
import { useLpmCommandLists } from "../../store/lpmCommands";
import { useProjectArchiveStore } from "../../store/projectArchive";
import { useSettingsStore } from "../../store/settings";
import { useShownProjects } from "../../store/shownProjects";
import { useTerminalTargets } from "../../store/terminalTargets";
import { useTerminalTitles } from "../../store/terminalTitles";
import { initTodos, useTodos } from "../../store/todos";
import { GLOBAL_TERMINALS_KEY } from "../../terminals";
import type { ProjectInfo } from "../../types";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { usePaletteGit } from "./usePaletteGit";
import { usePalettePulls } from "./usePalettePulls";

// Everything the palette can reach, read from the stores the rest of the app
// already keeps. Mounted only while the palette is up, so none of it is
// watched the rest of the time.
export function usePaletteItems(machines: Machines): { items: PaletteItem[]; projects: ProjectInfo[] } {
  const view = useAppStore((s) => s.view);
  const lastProject = useAppStore((s) => s.selected);
  const selected = view === "projects" ? lastProject : null;
  const recent = useAppStore((s) => s.mruProjects);
  const projects = useShownProjects();
  const targets = useTerminalTargets((s) => s.byProject);
  const titles = useTerminalTitles((s) => s.byProject);
  const home = view === "terminals" ? GLOBAL_TERMINALS_KEY : selected;
  const current = useTerminalTitles((s) => (home ? (s.onScreenByProject[home] ?? null) : null));
  const problems = useAgentProblems((s) => s.byTerminal);
  const archived = useProjectArchiveStore((s) => s.byMachine);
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
        {
          projects,
          targets,
          titles,
          global: { key: GLOBAL_TERMINALS_KEY, entries: globalEntries },
          now,
          current,
          problems,
          machines,
        },
        tabActs,
      ),
    [projects, targets, titles, globalEntries, now, current, problems, machines],
  );
  const projectRows = useMemo(
    () => projectItems(projects, selected, recent, projectActs, machines),
    [projects, selected, recent, machines],
  );
  const archivedRows = useMemo(() => archivedItems(archived, now, archivedActs, machines), [archived, now, machines]);
  const services = useMemo(
    () => serviceItems(projects, selected, serviceActs, machines),
    [projects, selected, machines],
  );
  const actions = useMemo(() => actionItems(projects, selected, actionActs, machines), [projects, selected, machines]);
  const selectedLabel = selected
    ? (whereDetail(displayNameForProjectName(selected, projects), selected, machines) ?? "")
    : "";
  const root = projects.find((p) => p.name === selected)?.root ?? "";
  const git = usePaletteGit(root);
  const pulls = usePalettePulls(selected ?? "", root, git);
  const gitRows = useMemo(
    () =>
      selected && root && git
        ? gitItems({ name: selected, label: selectedLabel, root }, git, gitActs, pulls)
        : [],
    [selected, root, git, pulls, selectedLabel],
  );
  const skills = useMemo(() => skillItems(skillLists, selected, skillActs), [skillLists, selected]);
  const todoRows = useMemo(() => todoItems(todos, projects, todoActs, machines), [todos, projects, machines]);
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
              label: selectedLabel,
              duplicateShortcut,
              tab: shareTab,
            }
          : null,
        commandActs,
      ),
    [selected, selectedLabel, duplicateShortcut, shareTab],
  );

  const newTerminals = useMemo(
    () =>
      newTerminalItems(
        { projects, current: lastProject ?? recent[0] ?? null, globalKey: GLOBAL_TERMINALS_KEY, machines },
        terminalActs,
      ),
    [projects, lastProject, recent, machines],
  );

  const items = useMemo(
    () => [
      ...tabs,
      ...projectRows,
      ...archivedRows,
      ...services,
      ...actions,
      ...gitRows,
      ...newTerminals,
      ...commands,
      ...skills,
      ...todoRows,
      ...settings,
    ],
    [tabs, projectRows, archivedRows, services, actions, gitRows, newTerminals, commands, skills, todoRows, settings],
  );
  return { items, projects };
}
