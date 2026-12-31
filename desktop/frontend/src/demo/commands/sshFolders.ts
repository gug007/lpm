import type { CommandMap } from "../backend";
import { wait } from "../wait";
import { freeName } from "./state";

const HOME = "/home/deploy";

// The folders of a pretend server, the same whichever one is typed.
const FOLDERS: Record<string, string[]> = {
  "/": ["etc", "home", "opt", "srv", "var"],
  "/home": ["deploy"],
  [HOME]: ["backups", "scripts"],
  "/srv": ["api", "web", "worker"],
  "/srv/web": ["app", "logs", "releases"],
  "/var": ["log", "www"],
  "/var/www": ["html"],
};

function resolved(path: string): string {
  const typed = path.trim().replace(/\/+$/, "") || (path.trim() ? "/" : HOME);
  return typed === "~" ? HOME : typed.replace(/^~(?=\/)/, HOME);
}

const parentOf = (path: string) => (path === "/" ? null : path.slice(0, path.lastIndexOf("/")) || "/");

const known = (path: string) => path in FOLDERS || !!FOLDERS[parentOf(path) ?? ""]?.includes(path.split("/").pop()!);

function listing(path: string, note?: string) {
  const dirs = FOLDERS[path] ?? [];
  return { listing: { path, parent: parentOf(path), dirs, total: dirs.length, readable: true, note } };
}

export const sshFolderCommands: CommandMap = {
  ssh_list_folders: async ({ ssh, path, orHome }) => {
    await wait(350);
    const { host } = ssh as { host: string };
    const wanted = resolved(String(path));
    if (known(wanted)) return listing(wanted);
    const note = `There is no folder ${String(path).trim()} on ${host}.`;
    if (!orHome) throw new Error(note);
    return listing(HOME, note);
  },
  check_ssh_project: async () => {
    await wait(600);
    return {};
  },
  cancel_ssh_list_folders: () => null,
  free_project_name: ({ name }) => freeName(String(name)),
};
