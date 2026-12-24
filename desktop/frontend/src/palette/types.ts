// What the ⌘K palette lists: one row per thing it can reach, from every source
// (src/palette/sources), searched as one index.

export type PaletteKind =
  | "tab"
  | "project"
  | "service"
  | "action"
  | "git"
  | "command"
  | "skill"
  | "todo"
  | "setting"
  | "chat";

export type PaletteScope =
  | "all"
  | "projects"
  | "tabs"
  | "services"
  | "actions"
  | "skills"
  | "todos"
  | "settings"
  | "chats";

export type PaletteTone = "green" | "amber" | "red" | "blue" | "muted";

export interface PaletteRun {
  // Named for the hint beside the row: "Show", "Start", "Run".
  label: string;
  run: () => void;
}

export interface PaletteItem {
  id: string;
  kind: PaletteKind;
  title: string;
  emoji?: string;
  // Muted text after the title: its project, its page, its description.
  detail?: string;
  // Searched, never shown.
  keywords?: string;
  status?: string;
  tone?: PaletteTone;
  shortcut?: string;
  // Raises the row among equal matches, and orders the rows shown before
  // anything is typed: the project on screen, an agent that waits.
  boost?: number;
  // Shown before anything is typed.
  featured?: boolean;
  // Return.
  open: PaletteRun;
  // ⌘Return.
  alt?: PaletteRun;
  // Leaves the palette open: a row that only switches what it lists.
  stay?: boolean;
  // A chat hit: the words around the match.
  snippet?: { before: string; found: string; after: string };
}

export const KIND_TITLES: Record<PaletteKind, string> = {
  tab: "Tabs and agents",
  project: "Projects and copies",
  service: "Services",
  action: "Actions",
  git: "Git",
  command: "Go to",
  skill: "Skills",
  todo: "To-dos",
  setting: "Settings",
  chat: "Chats in every project",
};

export interface PaletteScopeDef {
  id: PaletteScope;
  label: string;
  kinds: readonly PaletteKind[];
}

export const PALETTE_SCOPES: readonly PaletteScopeDef[] = [
  {
    id: "all",
    label: "All",
    kinds: ["tab", "project", "service", "action", "git", "command", "skill", "todo", "setting", "chat"],
  },
  { id: "projects", label: "Projects", kinds: ["project"] },
  { id: "tabs", label: "Tabs", kinds: ["tab"] },
  { id: "services", label: "Services", kinds: ["service"] },
  { id: "actions", label: "Actions", kinds: ["action", "git", "command"] },
  { id: "skills", label: "Skills", kinds: ["skill"] },
  { id: "todos", label: "To-dos", kinds: ["todo"] },
  { id: "settings", label: "Settings", kinds: ["setting"] },
  { id: "chats", label: "Chats", kinds: ["chat"] },
];

export function scopeDef(scope: PaletteScope): PaletteScopeDef {
  return PALETTE_SCOPES.find((s) => s.id === scope) ?? PALETTE_SCOPES[0];
}

export function nextScope(scope: PaletteScope, step: 1 | -1): PaletteScope {
  const at = PALETTE_SCOPES.findIndex((s) => s.id === scope);
  const n = PALETTE_SCOPES.length;
  return PALETTE_SCOPES[(at + step + n) % n].id;
}
