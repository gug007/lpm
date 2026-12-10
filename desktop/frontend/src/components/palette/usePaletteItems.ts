import { useEffect, useMemo, useState } from "react";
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
import { buildSearchEntries } from "../../settings-registry";
import { useAppStore } from "../../store/app";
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
  const commands = useMemo(
    () =>
      commandItems(
        selected ? { name: selected, label: displayNameForProjectName(selected, projects) } : null,
        commandActs,
      ),
    [selected, projects],
  );

  const items = useMemo(
    () => [...tabs, ...projectRows, ...services, ...actions, ...commands, ...skills, ...todoRows, ...settings],
    [tabs, projectRows, services, actions, commands, skills, todoRows, settings],
  );
  return { items, projects };
}
