import type { SkillsTabView } from "../../components/commands/skillsTabView";
import { chordLabel, type Chord } from "../../keys";
import type { ProjectDetailTarget, SettingsTab, View } from "../../store/app";
import type { PaletteItem } from "../types";

export interface CommandActs {
  view: (view: View) => void;
  settingsTab: (tab: SettingsTab) => void;
  todos: () => void;
  usage: () => void;
  addProject: () => void;
  connectPhone: () => void;
  feedback: () => void;
  toggleSidebar: () => void;
  board: () => void;
  projectView: (project: string, target: ProjectDetailTarget) => void;
  skillsTab: (project: string, view: SkillsTabView) => void;
}

const cmd = (key: string, mods: Omit<Chord, "key"> = {}) => chordLabel({ key, meta: true, ...mods });

interface CommandText {
  id: string;
  title: string;
  keywords?: string;
  shortcut?: string;
}

interface CommandDef extends CommandText {
  run: (acts: CommandActs) => void;
}

const APP_COMMANDS: CommandDef[] = [
  { id: "todos", title: "To-dos", keywords: "tasks list", run: (a) => a.todos() },
  { id: "terminals", title: "Terminals", keywords: "shell global", run: (a) => a.view("terminals") },
  { id: "automations", title: "Automations", keywords: "jobs schedule cron triggers", run: (a) => a.view("scheduled") },
  { id: "ports", title: "Ports", keywords: "listening localhost", shortcut: cmd("y"), run: (a) => a.view("ports") },
  {
    id: "board",
    title: "Board",
    keywords: "agents cards overview grid all projects",
    shortcut: cmd("b", { shift: true }),
    run: (a) => a.board(),
  },
  { id: "archive", title: "Archive", keywords: "archived projects", run: (a) => a.view("archive") },
  { id: "gallery", title: "Gallery", keywords: "images video", run: (a) => a.view("gallery") },
  { id: "usage", title: "Usage", keywords: "limits tokens cost", run: (a) => a.usage() },
  { id: "stats", title: "Stats", keywords: "statistics", run: (a) => a.view("stats") },
  { id: "settings", title: "Settings", keywords: "preferences", shortcut: cmd(","), run: (a) => a.view("settings") },
  {
    id: "shortcuts",
    title: "Keyboard shortcuts",
    keywords: "hotkeys keys",
    shortcut: cmd("/"),
    run: (a) => a.settingsTab("shortcuts"),
  },
  { id: "add-project", title: "Add a project…", keywords: "new folder clone ssh", run: (a) => a.addProject() },
  { id: "phone", title: "Connect your phone…", keywords: "mobile lpm link ios android", run: (a) => a.connectPhone() },
  { id: "feedback", title: "Send feedback…", keywords: "bug idea", run: (a) => a.feedback() },
  { id: "sidebar", title: "Show or hide the sidebar", shortcut: cmd("b"), run: (a) => a.toggleSidebar() },
];

const PROJECT_COMMANDS: (CommandText & { run: (acts: CommandActs, project: string) => void })[] = [
  {
    id: "config",
    title: "Edit the project's config",
    keywords: "yaml lpm.yml services",
    shortcut: cmd("e"),
    run: (a, p) => a.projectView(p, "config"),
  },
  { id: "notes", title: "Project notes", shortcut: cmd("n", { shift: true }), run: (a, p) => a.projectView(p, "notes") },
  { id: "memory", title: "Memory", keywords: "sessions", shortcut: cmd("m", { shift: true }), run: (a, p) => a.projectView(p, "memory") },
  { id: "skills", title: "Skills", keywords: "slash commands prompts", run: (a, p) => a.skillsTab(p, "skills") },
  {
    id: "mcp",
    title: "MCP servers",
    keywords: "model context protocol tools claude codex",
    run: (a, p) => a.skillsTab(p, "mcp"),
  },
];

// Places and app commands; the project on screen adds its config, notes,
// memory, skills and MCP servers.
export function commandItems(project: { name: string; label: string } | null, acts: CommandActs): PaletteItem[] {
  const items: PaletteItem[] = APP_COMMANDS.map((def) => ({
    id: `command:${def.id}`,
    kind: "command",
    title: def.title,
    keywords: def.keywords,
    shortcut: def.shortcut,
    open: { label: "Open", run: () => def.run(acts) },
  }));
  if (!project) return items;
  for (const def of PROJECT_COMMANDS) {
    items.push({
      id: `command:${def.id}`,
      kind: "command",
      title: def.title,
      detail: project.label,
      keywords: def.keywords,
      shortcut: def.shortcut,
      open: { label: "Open", run: () => def.run(acts, project.name) },
    });
  }
  return items;
}
