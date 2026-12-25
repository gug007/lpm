import { slugify } from "./slugify";

// The name a new SSH project is offered: the folder it opens, or the account it
// signs in with when there is no folder to name it after.
export interface NameIdea {
  name: string;
  fromFolder: boolean;
}

export function suggestSshProjectName({ dir, user, host }: { dir: string; user: string; host: string }): NameIdea {
  const folder = folderSlug(dir);
  if (folder) return { name: folder, fromFolder: true };
  return { name: slugify([user.trim(), host.trim()].filter(Boolean).join("-")), fromFolder: false };
}

function folderSlug(dir: string): string {
  const last = dir.trim().replace(/\/+$/, "").split("/").pop() ?? "";
  return last === "~" ? "" : slugify(last.replace(/^\.+/, ""));
}

// What stands under the name while it is still lpm's: a name bumped past one
// that is taken needs saying even when it didn't come from the folder.
export function nameHint(idea: NameIdea, free: string): string | null {
  if (!free) return null;
  if (free !== idea.name) return `“${idea.name}” is taken, so this is the next free name.`;
  return idea.fromFolder ? "Taken from the folder. Change it if you like." : null;
}

// The sentence for a name the form can only learn is refused by trying it.
export function nameProblem(error: string, name: string): string | null {
  if (/^project .* already exists$/s.test(error)) {
    return `A project named “${name}” already exists. Choose another name.`;
  }
  if (error.startsWith("invalid project name")) return `“${name}” can't be a project's name. Choose another one.`;
  return null;
}
