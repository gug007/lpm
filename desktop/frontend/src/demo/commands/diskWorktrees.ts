import type { DiskItem } from "../../diskItems";
import { dirname, joinPath } from "../../path";
import type { CommandMap } from "../backend";
import { copyOf } from "./copies";
import { giveSlot } from "./copyPorts";
import { addProject, freeName, project } from "./state";

const opened = new Set<string>();

/** Whether a leftover worktree is a project by now. */
export const isOpened = (item: Pick<DiskItem, "id">) => opened.has(item.id);

export const diskWorktreeCommands: CommandMap = {
  disk_open_worktree: ({ item }) => {
    const [, from = "", branch = ""] = String(item).split("/");
    const src = project(from);
    if (!src || opened.has(String(item))) throw new Error("That worktree isn't there any more, or is in the sidebar already.");
    const name = freeName(`${from}-${branch}`);
    const copy = copyOf(src, name, joinPath(dirname(src.root), `.worktrees/${branch}`));
    copy.label = branch;
    copy.worktree = true;
    copy.worktreeBranch = branch;
    copy.git = { ...copy.git, branch, upstream: false, ahead: 0, behind: 0, pr: undefined, branches: [{ name: branch, ageMs: 0 }, ...copy.git.branches] };
    giveSlot(copy);
    addProject(copy);
    opened.add(String(item));
    return name;
  },
  copy_used: ({ name }) => project(String(name))?.usedAt ?? Math.floor(Date.now() / 1000),
};
