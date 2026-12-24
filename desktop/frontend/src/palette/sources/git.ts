import { count } from "../../count";
import type { DiffStat } from "../../hooks/useGitStatus";
import type { PaletteItem } from "../types";

export interface GitProject {
  name: string;
  label: string;
  root: string;
}

export interface GitState {
  branch: string;
  detached: boolean;
  uncommitted: number;
  ahead: number;
  behind: number;
  hasUpstream: boolean;
  hasRemote: boolean;
  diff: DiffStat | null;
}

export interface GitActs {
  commit: (project: GitProject) => void;
  push: (project: GitProject, git: GitState) => void;
  pull: (project: GitProject, git: GitState) => void;
  sync: (project: GitProject, git: GitState) => void;
  switchBranch: (project: GitProject) => void;
}

function changesText({ uncommitted, diff }: GitState): string {
  const files = count(diff?.files || uncommitted, "file", "files");
  if (!diff || diff.linesAdded + diff.linesRemoved === 0) return files;
  return `${files}, +${diff.linesAdded} −${diff.linesRemoved}`;
}

// What Git can do now for the project on screen, ahead of an equal match among
// the settings: "com" is Commit before it's the commit message's settings.
export function gitItems(project: GitProject, git: GitState, acts: GitActs): PaletteItem[] {
  const { branch, ahead, behind, hasUpstream } = git;
  const item = (id: string, title: string, detail: string, keywords: string, open: PaletteItem["open"]): PaletteItem => ({
    id: `git:${id}`,
    kind: "git",
    title,
    detail,
    keywords: `git ${keywords}`,
    boost: 5,
    open,
  });
  const run = (go: (project: GitProject, git: GitState) => void) => ({ label: "Run", run: () => go(project, git) });
  const items: PaletteItem[] = [];
  if (git.uncommitted > 0) {
    items.push(
      item("commit", "Commit changes…", changesText(git), "save", { label: "Open", run: () => acts.commit(project) }),
    );
  }
  if (hasUpstream && ahead > 0 && behind > 0) {
    const title = `Pull ${count(behind, "commit", "commits")}, then push ${ahead}`;
    items.push(item("sync", title, branch, "sync", run(acts.sync)));
  } else if (hasUpstream && ahead > 0) {
    items.push(item("push", `Push ${count(ahead, "commit", "commits")}`, branch, "sync upload", run(acts.push)));
  } else if (!hasUpstream && !git.detached && git.hasRemote && branch) {
    items.push(item("push", "Push this branch", branch, "publish upload", run(acts.push)));
  }
  if (hasUpstream) {
    const title = behind > 0 ? `Pull ${count(behind, "commit", "commits")}` : "Pull";
    items.push(item("pull", title, branch, "sync download update", run(acts.pull)));
  }
  items.push(
    item("switch", "Switch branch…", branch, "checkout change", {
      label: "Open",
      run: () => acts.switchBranch(project),
    }),
  );
  return items;
}
