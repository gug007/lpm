import { plural } from "./projectArchive";

// What an exported config would bring in (transfer/preview.rs), and the words the
// import dialog says it in.
export interface ImportItem {
  id: string;
  name: string;
  kind: "project" | "template" | "folder";
  // Where a project lives: its folder, or the server it is on.
  place?: string;
  // For one that exists already: "same", or whose is newer.
  compared?: "same" | "mine" | "file";
}

// What is added to the folders, to-dos and so on there are, never over them.
export interface ImportAdded {
  kind: "folders" | "rewrites" | "todos" | "memory";
  count: number;
  // The folders, the rewrites, or the projects the memory is of.
  names: string[];
}

export interface ImportPreview {
  path: string;
  file: string;
  fresh: ImportItem[];
  taken: ImportItem[];
  adds: ImportAdded[];
  // What is replaced whatever is chosen.
  replaces: string[];
}

export interface MissingFolder {
  project: string;
  root: string;
}

const COMPARED = {
  same: "same as yours",
  mine: "yours is newer",
  file: "the file's is newer",
};

export function importDetail(item: ImportItem): string {
  const parts = item.kind === "project" ? [] : [item.kind as string];
  if (item.compared) parts.push(COMPARED[item.compared]);
  else if (item.place) parts.push(item.place);
  return parts.join(" · ");
}

export function addedDetail({ kind, count, names }: ImportAdded): string {
  if (kind === "todos") return plural(count, "to-do");
  if (kind === "memory") return `${plural(count, "session")} · ${names.join(", ")}`;
  return names.join(", ");
}

const REPLACED: Record<string, string> = {
  settings: "settings",
  globalConfig: "global config",
  instructions: "AI writing instructions",
  terminals: "saved tabs",
};

const listed = new Intl.ListFormat("en-GB", { type: "conjunction" });

// What the import does besides the projects and templates listed above it.
export function importReplaces(preview: ImportPreview): string {
  const words = preview.replaces.map((key) => REPLACED[key]).filter(Boolean);
  const backup = "Your current setup is backed up first.";
  if (words.length === 0) return backup;
  const besides = preview.fresh.length + preview.taken.length + preview.adds.length > 0 ? " too" : "";
  const verb = words.length === 1 && words[0] === "global config" ? "is" : "are";
  return `Your ${listed.format(words)} ${verb} replaced${besides}. ${backup}`;
}
