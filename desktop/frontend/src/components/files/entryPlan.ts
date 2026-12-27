import { entryNameProblem, HOST_RULES, type NameRules } from "./entryName";
import { isUnder, namesIn, type NameEdit } from "./treeEdits";
import { childPath, parentPath, type Listing } from "./treeModel";
import { basename } from "../../path";

// What Enter does with the name typed for an entry, which can be a path to
// another folder of the project.
export interface EntryPlan {
  path: string;
  problem: string | null;
  // The folder it goes to, when that is not the one it is in or was asked for.
  goesTo: { dir: string; newFolders: number } | null;
  // A folder on the way that isn't listed yet; the plan is sure once it is.
  look: string | null;
  // It ends in a slash, so the name is still to come.
  unfinished: boolean;
}

const OUTSIDE = "Type a path inside the project";

export function planEntry(
  typed: string,
  edit: NameEdit,
  listings: ReadonlyMap<string, Listing>,
  rules: NameRules = HOST_RULES,
): EntryPlan {
  const renaming = edit.kind === "rename";
  const folder = renaming ? parentPath(edit.path) : edit.dir;
  const current = renaming ? basename(edit.path) : null;
  const plan: EntryPlan = { path: "", problem: null, goesTo: null, look: null, unfinished: false };
  const refuse = (problem: string): EntryPlan => ({ ...plan, problem });

  const clean = typed.trim();
  const slashes = rules.windows ? /[/\\]/ : /\//;
  if (!slashes.test(clean)) {
    const problem = entryNameProblem(clean, namesIn(listings, folder), current, rules);
    return { ...plan, path: childPath(folder, clean), problem };
  }

  const parts = clean.split(slashes);
  if (parts[0] === "" || (rules.windows && /^[a-z]:$/i.test(parts[0]))) return refuse(OUTSIDE);
  if (edit.isDir && !renaming) while (parts[parts.length - 1] === "") parts.pop();
  const last = parts.pop() ?? "";
  // A move to a folder keeps the name the entry has.
  plan.unfinished = last === "";
  const name = last || (current ?? "");

  const wanted = folder ? folder.split("/") : [];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (wanted.pop() === undefined) return refuse(OUTSIDE);
      continue;
    }
    const problem = entryNameProblem(part, [], null, rules);
    if (problem) return refuse(problem);
    wanted.push(part);
  }

  const fold = (s: string) => (rules.caseSensitive ? s : s.toLowerCase());
  let dir = "";
  let newFolders = 0;
  for (const [i, part] of wanted.entries()) {
    const listing = plan.look === null && newFolders === 0 ? listings.get(dir) : undefined;
    const found =
      listing?.status === "ready" ? listing.entries.find((e) => fold(e.name) === fold(part)) : undefined;
    if (found && !found.isDir) return refuse(`${childPath(dir, found.name)} is a file`);
    if (listing?.status === "ready" && !found) newFolders = wanted.length - i;
    else if (!found && newFolders === 0) plan.look ??= dir;
    dir = childPath(dir, found?.name ?? part);
  }
  const listed = plan.look === null && newFolders === 0;
  if (listed && listings.get(dir)?.status !== "ready") plan.look = dir;

  if (renaming && edit.isDir && isUnder(dir, edit.path)) return refuse(`Can't move ${current} into itself`);
  if (dir !== folder) plan.goesTo = { dir, newFolders };
  if (name) {
    const siblings = listed ? namesIn(listings, dir) : [];
    plan.problem = entryNameProblem(name, siblings, dir === folder ? current : null, rules);
  }
  return { ...plan, path: childPath(dir, name) };
}
