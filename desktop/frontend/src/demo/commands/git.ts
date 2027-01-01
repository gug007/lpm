import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import { projectAt, record, type Project } from "./state";
import { imageVersion } from "./changedPictures";
import { diff, lineCounts } from "./changeText";
import { commitPartCommands } from "./commitParts";
import { commitsOnlyIn, copyMergeCommands } from "./copyMerge";
import { fileMarkCommands } from "./fileMarks";
import { branchFileDiffs } from "./history";
import { isTurn, lastTurnCommands, turnFileDiffs } from "./lastTurn";
import { pullFileDiffs } from "./pulls";
import type { BranchLinksInfo } from "../../branchWeb";

const now = () => Date.now();

function repo(cwd: unknown): Project | undefined {
  return projectAt(String(cwd));
}

function gitChanged(p: Project): void {
  emitEvent("git-changed", { path: p.root, files: null });
}

function manifestVersion(text: string | undefined): string {
  try {
    const version = text ? (JSON.parse(text) as { version?: unknown }).version : undefined;
    return typeof version === "string" ? version : "";
  } catch {
    return "";
  }
}

const commitMessage = (p: Project) => {
  const files = p.git.changes.map((c) => c.path.split("/").pop()).join(", ");
  return `Update ${files}\n\nTouches ${p.git.changes.length} file${p.git.changes.length === 1 ? "" : "s"} on ${p.git.branch}.`;
};

function branchList(cwd: unknown) {
  const branches = repo(cwd)?.git.branches ?? [];
  const local = new Set(branches.filter((b) => !b.remote).map((b) => b.name));
  return branches
    .map((b) => ({ ...b, name: b.remote ? b.name.replace(`${b.remote}/`, "") : b.name }))
    .filter((b) => !b.remote || !local.has(b.name))
    .map((b) => ({
      name: b.name,
      committerDate: Math.floor((now() - b.ageMs) / 1000),
      ...(b.remote ? { remote: b.remote } : {}),
    }));
}

export const gitCommands: CommandMap = {
  git_status: ({ cwd }) => {
    const p = repo(cwd);
    return {
      branch: p?.git.branch ?? "main",
      detached: false,
      uncommitted: p?.git.changes.length ?? 0,
      isGitRepo: !!p,
      hasUpstream: p?.git.upstream ?? false,
      ahead: p?.git.ahead ?? 0,
      behind: p?.git.behind ?? 0,
      hasRemote: true,
    };
  },
  git_origin_status: ({ cwd }) => {
    const p = repo(cwd);
    return {
      branch: p?.git.branch ?? "main",
      hasUpstream: p?.git.upstream ?? false,
      ahead: p?.git.ahead ?? 0,
      behind: p?.git.behind ?? 0,
      base: "",
      baseBehind: 0,
      conflicted: false,
      changes: p?.git.changes.length ?? 0,
      fetched: true,
    };
  },
  git_default_branch: () => "main",
  git_commit_count: ({ cwd, from, to }) => {
    const git = repo(cwd)?.git;
    if (from === "HEAD") return git?.branches.find((b) => b.name === to && !b.remote)?.onlyHere?.count ?? 0;
    return git && from === git.branch && to === `origin/${from}` ? git.behind : 0;
  },
  git_host_info: () => ({ kind: "github", host: "github.com", cliFound: true }),
  copy_only_here: ({ cwd }) => {
    const p = repo(cwd);
    if (!p?.parentName) return null;
    const { branch, ahead } = p.git;
    const commits = commitsOnlyIn(p);
    const head = `${branch}@${ahead}`;
    return { commits, offHead: 0, stashes: 0, head, ...(p.worktree && { branch }), ignored: [] };
  },
  ...copyMergeCommands,
  project_row_stats: ({ cwd }) => {
    const p = repo(cwd);
    const counts = (p?.git.changes ?? []).map(lineCounts);
    const age = p?.git.branches.find((b) => b.name === p.git.branch && !b.remote)?.ageMs ?? 3_600_000;
    return {
      branch: p?.git.branch ?? "",
      defaultBranch: p ? "main" : "",
      insertions: counts.reduce((n, c) => n + c.added, 0),
      deletions: counts.reduce((n, c) => n + c.removed, 0),
      files: p?.git.changes.length ?? 0,
      lastCommitAt: p ? Math.floor((now() - age) / 1000) : 0,
      version: manifestVersion(p?.files["package.json"]),
    };
  },
  merge_trial: () => [],
  git_merge: ({ cwd, branch }) => {
    const p = repo(cwd);
    const merged = p?.git.branches.find((b) => b.name === branch && !b.remote);
    if (!p || !merged?.onlyHere) return null;
    p.git.ahead += merged.onlyHere.count + 1;
    merged.onlyHere = undefined;
    gitChanged(p);
    return null;
  },
  git_merge_state: () => ({ merging: false, source: "", files: [] }),
  list_branches: ({ cwd }) => branchList(cwd),
  search_branches: ({ cwd, query }) => {
    const wanted = String(query).trim().toLowerCase();
    return branchList(cwd).filter((b) => b.name.toLowerCase().includes(wanted));
  },
  branch_links: ({ cwd }): BranchLinksInfo => {
    const p = repo(cwd);
    if (!p) return { kind: "", repoUrl: "", local: [] };
    const onOrigin = new Set(
      p.git.branches.filter((b) => b.remote === "origin").map((b) => b.name.replace("origin/", "")),
    );
    const local = p.git.branches
      .filter((b) => !b.remote)
      .map((b) => {
        const pushed = onOrigin.has(b.name) || (b.name === p.git.branch && p.git.upstream);
        return { name: b.name, remoteName: pushed ? b.name : "", gone: false };
      });
    const repoUrl = p.git.pr?.url.replace(/\/pull\/\d+$/, "") ?? `https://github.com/acme/${p.parentName ?? p.name}`;
    return { kind: "github", repoUrl, local };
  },
  checkout_branch: ({ cwd, branch }) => {
    const p = repo(cwd);
    if (!p) return null;
    const name = String(branch).replace(/^origin\//, "");
    p.git.branch = name;
    if (!p.git.branches.some((b) => b.name === name && !b.remote)) {
      p.git.branches.unshift({ name, ageMs: 60_000 });
    }
    p.git.ahead = 0;
    p.git.behind = 0;
    gitChanged(p);
    return null;
  },
  branch_loss: ({ cwd, name }) => {
    const branch = repo(cwd)?.git.branches.find((b) => b.name === name && !b.remote);
    const only = branch?.onlyHere;
    if (!branch || !only) return { count: 0, newestSubject: "", newestDate: 0, alsoOn: "main" };
    const newestDate = Math.floor((now() - branch.ageMs) / 1000);
    return { count: only.count, newestSubject: only.newest, newestDate, alsoOn: "" };
  },
  create_branch: ({ cwd, name, issue }) => {
    const p = repo(cwd);
    if (!p) return null;
    const branch = String(name);
    p.git.branches.unshift({ name: branch, ageMs: 0 });
    p.git = { ...p.git, branch, upstream: false, ahead: 0, behind: 0, pr: undefined, issue: issue as number | undefined };
    gitChanged(p);
    return null;
  },
  git_changed_files: ({ cwd }) =>
    (repo(cwd)?.git.changes ?? []).map((c) => ({ path: c.path, status: c.status, staged: false })),
  git_diff_stat: ({ cwd }) => {
    const changes = repo(cwd)?.git.changes ?? [];
    const counts = changes.map(lineCounts);
    return {
      files: changes.length,
      linesAdded: counts.reduce((n, c) => n + c.added, 0),
      linesRemoved: counts.reduce((n, c) => n + c.removed, 0),
    };
  },
  git_file_line_counts: ({ cwd }) =>
    (repo(cwd)?.git.changes ?? []).map((c) => ({ path: c.path, ...lineCounts(c) })),
  git_file_diff: ({ cwd, path }) => diff(repo(cwd)?.git.changes.find((c) => c.path === path)),
  git_file_diffs: ({ cwd, files, source, head }) => {
    if (isTurn(head)) return turnFileDiffs(cwd);
    if (head) return pullFileDiffs(cwd, String(head));
    if (source === "base") return branchFileDiffs(cwd, ((files as { path: string }[]) ?? []).map((f) => f.path));
    const p = repo(cwd);
    if (p) record("review", p.name, "changes");
    return Object.fromEntries(
      ((files as { path: string }[]) ?? []).map((f) => [f.path, diff(p?.git.changes.find((c) => c.path === f.path))]),
    );
  },
  git_image_version: imageVersion,
  ...lastTurnCommands,
  ...fileMarkCommands,
  generate_commit_message: ({ cwd }) => {
    const p = repo(cwd);
    return p ? commitMessage(p) : "Update files";
  },
  generate_commit_split: ({ cwd, files }) => {
    const p = repo(cwd);
    const byFolder = new Map<string, string[]>();
    for (const file of (files as string[] | undefined) ?? []) {
      const folder = file.includes("/") ? file.split("/")[0] : "";
      byFolder.set(folder, [...(byFolder.get(folder) ?? []), file]);
    }
    const groups = [...byFolder.entries()];
    if (groups.length > 5) groups[4] = [groups[4][0], groups.slice(4).flatMap(([, paths]) => paths)];
    return groups.slice(0, 5).map(([folder, paths], i) => ({
      message: i === 0 && p ? commitMessage(p) : `chore(${folder || "repo"}): update ${paths.length} file${paths.length === 1 ? "" : "s"}`,
      files: paths,
    }));
  },
  git_scan_secrets: () => [],
  ...commitPartCommands,
  git_commit: ({ cwd, files }) => {
    const p = repo(cwd);
    if (!p) return null;
    const picked = new Set((files as string[] | undefined) ?? p.git.changes.map((c) => c.path));
    p.git.changes = p.git.changes.filter((c) => !picked.has(c.path));
    p.git.ahead += 1;
    gitChanged(p);
    return null;
  },
  // The sample's repos have no hooks, so every commit goes through.
  git_commit_checked: (args) =>
    args.amend ? gitCommands.git_amend_commit({ ...args, hash: args.amend }) : gitCommands.git_commit(args),
  git_amend_commit: ({ cwd, files }) => {
    const p = repo(cwd);
    if (!p) return null;
    const picked = new Set((files as string[] | undefined) ?? []);
    p.git.changes = p.git.changes.filter((c) => !picked.has(c.path));
    gitChanged(p);
    return null;
  },
  git_push: ({ cwd }) => {
    const p = repo(cwd);
    if (p) {
      p.git.ahead = 0;
      p.git.upstream = true;
      gitChanged(p);
    }
    return null;
  },
};
