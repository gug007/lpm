import type { SkillsTabView } from "../../components/commands/skillsTabView";
import { chordLabel, type Chord } from "../../keys";
import type { ProjectDetailTarget, SettingsTab, View } from "../../store/app";
import type { DuplicateMode } from "../../types";
import type { PaletteItem } from "../types";

export interface CommandActs {
  view: (view: View) => void;
  settingsTab: (tab: SettingsTab) => void;
  todos: () => void;
  usage: () => void;
  addProject: () => void;
  connectPhone: () => void;
  lessons: () => void;
  feedback: () => void;
  toggleSidebar: () => void;
  board: () => void;
  projectView: (project: string, target: ProjectDetailTarget) => void;
  skillsTab: (project: string, view: SkillsTabView) => void;
  resumeSession: (project: string) => void;
  duplicate: (project: string, mode: DuplicateMode) => void;
  joinSharedTab: () => void;
  shareTab: (project: string, terminalId: string, label: string) => void;
  checkUpdates: () => void;
}

// The project on screen, for the commands that act on it.
export interface CommandProject {
  name: string;
  label: string;
  /** The Duplicate chord as the project menu shows it. */
  duplicateShortcut?: string;
  /** The terminal tab in front, when it can be shared. */
  tab?: { id: string; label: string } | null;
  /** Its agents browse here, not on an SSH host. */
  hasSites?: boolean;
}

const cmd = (key: string, mods: Omit<Chord, "key"> = {}) => chordLabel({ key, meta: true, ...mods });

interface CommandText {
  id: string;
  title: string;
  // Muted after the title, and searched: what the place is for.
  detail?: string;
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
  {
    id: "disk",
    title: "Disk space",
    keywords: "clean up free storage cache node_modules build simulators",
    run: (a) => a.view("disk"),
  },
  { id: "gallery", title: "Gallery", keywords: "images video", run: (a) => a.view("gallery") },
  {
    id: "usage",
    title: "Usage",
    detail: "Plan limits",
    keywords: "5-hour weekly quota reset accounts",
    run: (a) => a.usage(),
  },
  {
    id: "stats",
    title: "Stats",
    detail: "Tokens and cost",
    keywords: "statistics spend spent price pricing money dollars",
    run: (a) => a.view("stats"),
  },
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
  {
    id: "join-tab",
    title: "Join a shared tab…",
    keywords: "invite link guest live collaborate",
    run: (a) => a.joinSharedTab(),
  },
  { id: "lessons", title: "Lessons", keywords: "videos tutorials learn how to help guide", run: (a) => a.lessons() },
  { id: "feedback", title: "Get support…", keywords: "feedback bug idea help issue fix", run: (a) => a.feedback() },
  { id: "updates", title: "Check for updates", keywords: "update upgrade new version release", run: (a) => a.checkUpdates() },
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
  {
    id: "sites",
    title: "Browser & sign-ins",
    keywords: "sign in signin login password site website chrome",
    run: (a, p) => a.projectView(p, "sites"),
  },
  {
    id: "resume-session",
    title: "Resume session…",
    keywords: "past history reopen continue conversations chats",
    run: (a, p) => a.resumeSession(p),
  },
  { id: "duplicate", title: "Duplicate project…", keywords: "copy clone parallel", run: (a, p) => a.duplicate(p, "copy") },
  {
    id: "worktree",
    title: "New worktree…",
    keywords: "git branch copy duplicate",
    run: (a, p) => a.duplicate(p, "worktree"),
  },
];

// Places and app commands; the project on screen adds its config, notes,
// memory, skills and MCP servers, its sites and logins, its past sessions, its
// Duplicate and New worktree, and sharing the tab in front.
export function commandItems(project: CommandProject | null, acts: CommandActs): PaletteItem[] {
  const items: PaletteItem[] = APP_COMMANDS.map((def) => ({
    id: `command:${def.id}`,
    kind: "command",
    title: def.title,
    detail: def.detail,
    keywords: def.keywords,
    shortcut: def.shortcut,
    open: { label: "Open", run: () => def.run(acts) },
  }));
  if (!project) return items;
  for (const def of PROJECT_COMMANDS) {
    if (def.id === "sites" && !project.hasSites) continue;
    items.push({
      id: `command:${def.id}`,
      kind: "command",
      title: def.title,
      detail: project.label,
      keywords: def.keywords,
      shortcut: def.id === "duplicate" ? project.duplicateShortcut : def.shortcut,
      open: { label: "Open", run: () => def.run(acts, project.name) },
    });
  }
  const tab = project.tab;
  if (tab) {
    items.push({
      id: "command:share-tab",
      kind: "command",
      title: "Share tab…",
      detail: `${tab.label} · ${project.label}`,
      keywords: "invite guest live collaborate pair link",
      open: { label: "Open", run: () => acts.shareTab(project.name, tab.id, tab.label) },
    });
  }
  return items;
}
