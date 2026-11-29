import { main } from "../bridge/models";
import type { PullRequestState } from "./types";

export interface LocalBranchLink {
  name: string;
  // Its branch on origin; empty when origin has none.
  remoteName: string;
  // The branch it tracked was deleted on origin.
  gone: boolean;
}

export interface BranchLinksInfo {
  kind: "github" | "gitlab" | "";
  repoUrl: string;
  local: LocalBranchLink[];
}

export interface BranchPull {
  branch: string;
  number: number;
  url: string;
  state: PullRequestState;
  isDraft: boolean;
  title: string;
  // The branch's other pull requests, newest first.
  others: number[];
}

export interface BranchWebIndex {
  kind: "github" | "gitlab";
  repoUrl: string;
  local: ReadonlyMap<string, LocalBranchLink>;
  pulls: ReadonlyMap<string, BranchPull>;
}

// What a branch row's split pill opens.
export interface BranchWeb {
  kind: BranchWebIndex["kind"];
  // The branch's page, null when origin doesn't have it.
  branchUrl: string | null;
  // What origin calls the branch, which can differ from the local name.
  remoteName: string;
  missing: "gone" | "notPushed" | null;
  pr: BranchPull | null;
}

export function indexBranchWeb(links: BranchLinksInfo | null, pulls: BranchPull[]): BranchWebIndex | null {
  if (!links?.kind || !links.repoUrl) return null;
  return {
    kind: links.kind,
    repoUrl: links.repoUrl,
    local: new Map(links.local.map((l) => [l.name, l])),
    pulls: new Map(pulls.map((p) => [p.branch, p])),
  };
}

export function branchPageUrl(kind: BranchWebIndex["kind"], repoUrl: string, name: string): string {
  const path = name.split("/").map(encodeURIComponent).join("/");
  return `${repoUrl}${kind === "gitlab" ? "/-/tree/" : "/tree/"}${path}`;
}

export function branchWeb(branch: main.Branch, index: BranchWebIndex | null): BranchWeb | null {
  if (!index) return null;
  let remoteName = branch.name;
  let missing: BranchWeb["missing"] = null;
  if (branch.remote) {
    if (branch.remote !== "origin") return null;
  } else {
    const local = index.local.get(branch.name);
    remoteName = local?.remoteName || branch.name;
    missing = local?.gone ? "gone" : local?.remoteName ? null : "notPushed";
  }
  const pr = index.pulls.get(remoteName) ?? null;
  if (missing === "notPushed" && !pr) return null;
  return {
    kind: index.kind,
    branchUrl: missing ? null : branchPageUrl(index.kind, index.repoUrl, remoteName),
    remoteName,
    missing,
    pr,
  };
}
