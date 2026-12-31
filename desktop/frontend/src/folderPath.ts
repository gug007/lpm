import { isWindowsHostPath } from "./peer/markers";

// A folder path as it is typed for another machine: the folder whose contents
// are listed, and the start of a name in it.

const windows = (path: string) => isWindowsHostPath(path) || /^[a-z]:$/i.test(path);
const separator = (path: string) => (windows(path) && !path.includes("/") ? "\\" : "/");

/** The path with a separator at its end, ready for a name to follow. */
export function asParent(path: string): string {
  if (!path) return "";
  return /[/\\]$/.test(path) && (path.endsWith("/") || windows(path)) ? path : path + separator(path);
}

export function joinFolder(parent: string, name: string): string {
  return asParent(parent) + name;
}

/** `folder` is null while no separator is typed yet. "~" is a folder by itself. */
export function splitTyped(text: string): { folder: string | null; name: string } {
  if (text === "~") return { folder: "~", name: "" };
  const at = Math.max(text.lastIndexOf("/"), windows(text.slice(0, 3)) ? text.lastIndexOf("\\") : -1);
  return at === -1 ? { folder: null, name: text } : { folder: text.slice(0, at + 1), name: text.slice(at + 1) };
}

export function sameFolder(a: string, b: string): boolean {
  const plain = (path: string) => {
    const parent = asParent(path);
    return windows(path) ? parent.replace(/\\/g, "/").toLowerCase() : parent;
  };
  return plain(a) === plain(b);
}

/** The folders a typed name narrows the list to: those that start with it, or
 *  else those that have it somewhere. */
export function matchFolders(dirs: string[], name: string): string[] {
  const typed = name.toLowerCase();
  if (!typed) return dirs;
  const starting = dirs.filter((dir) => dir.toLowerCase().startsWith(typed));
  return starting.length > 0 ? starting : dirs.filter((dir) => dir.toLowerCase().includes(typed));
}

/** The rest of the first folder that starts with the typed name. */
export function completion(matches: string[], name: string): string {
  const first = matches[0];
  return name && first?.toLowerCase().startsWith(name.toLowerCase()) ? first.slice(name.length) : "";
}

/** Why a folder didn't open there, in the words an SSH server's list has. */
export function folderError(raw: string, path: string, machine: string): string {
  if (/os error [23]\)|no such file/i.test(raw)) return `There is no folder ${path} on ${machine}.`;
  if (/^not a directory/i.test(raw)) return `${path} on ${machine} is a file, not a folder.`;
  if (/os error (1|5|13)\)|permission denied/i.test(raw)) return `lpm isn't allowed to open ${path} on ${machine}.`;
  return raw;
}
