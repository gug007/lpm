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
  | "awake"
  | "setting"
  | "file"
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

export type PaletteTone = "green" | "amber" | "red" | "blue" | "violet" | "muted";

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
  // Another name for it, as good as the title: "PR".
  alias?: string;
  status?: string;
  // Colors the dot, and the status unless that has its own.
  tone?: PaletteTone;
  statusTone?: PaletteTone;
  shortcut?: string;
  // Drawn in place of its kind's own: a row that makes something new.
  icon?: "add" | "archive" | "pull" | "list";
  // Words that bring the row to the top once one of them is typed.
  leads?: string;
  // Listed only when the query has a word from each of these.
  needs?: readonly string[];
  // Listed only once something is typed, after the rest of its kind.
  aside?: boolean;
  // Out of reach for now: drawn dimmed.
  dim?: boolean;
  // Raises the row among equal matches, and orders the rows shown before
  // anything is typed: the project on screen, an agent that waits.
  boost?: number;
  // Shown before anything is typed.
  featured?: boolean;
  // Return.
  open: PaletteRun;
  // ⌘Return.
  alt?: PaletteRun;
  // Names ⌘Return on the row as well as in the footer.
  altOnRow?: boolean;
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
  awake: "Keep awake",
  setting: "Settings",
  file: "Files",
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
    kinds: ["tab", "project", "service", "action", "git", "command", "skill", "todo", "awake", "setting", "file", "chat"],
  },
  { id: "projects", label: "Projects", kinds: ["project"] },
  { id: "tabs", label: "Tabs", kinds: ["tab"] },
  { id: "services", label: "Services", kinds: ["service"] },
  { id: "actions", label: "Actions", kinds: ["action", "git", "command", "awake"] },
  { id: "skills", label: "Skills", kinds: ["skill"] },
  { id: "todos", label: "To-dos", kinds: ["todo"] },
  { id: "settings", label: "Settings", kinds: ["setting"] },
  { id: "chats", label: "Chats", kinds: ["chat"] },
];

export function scopeDef(scope: PaletteScope): PaletteScopeDef {
  return PALETTE_SCOPES.find((s) => s.id === scope) ?? PALETTE_SCOPES[0];
}

// The list that holds only this kind, and what it's grouped with.
export function ownScope(kind: PaletteKind): PaletteScopeDef | undefined {
  return PALETTE_SCOPES.find((s) => s.id !== "all" && s.kinds.includes(kind));
}

export function nextScope(scope: PaletteScope, step: 1 | -1): PaletteScope {
  const at = PALETTE_SCOPES.findIndex((s) => s.id === scope);
  const n = PALETTE_SCOPES.length;
  return PALETTE_SCOPES[(at + step + n) % n].id;
}
