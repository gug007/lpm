import { describe, expect, it } from "vitest";
import { main } from "../bridge/models";
import { branchPageUrl, branchWeb, indexBranchWeb, type BranchLinksInfo, type BranchPull } from "./branchWeb";

const branch = (name: string, remote = "") => ({ name, remote, committerDate: 0 }) as main.Branch;

const pull = (branchName: string, number: number, state: BranchPull["state"] = "MERGED"): BranchPull => ({
  branch: branchName,
  number,
  url: `https://github.com/acme/app/pull/${number}`,
  state,
  isDraft: false,
  title: `PR ${number}`,
  others: [],
});

const links: BranchLinksInfo = {
  kind: "github",
  repoUrl: "https://github.com/acme/app",
  local: [
    { name: "main", remoteName: "main", gone: false },
    { name: "feat/os", remoteName: "feat/os", gone: false },
    { name: "feat/merge", remoteName: "feat/merge", gone: true },
    { name: "fix/ime", remoteName: "", gone: false },
    { name: "fix/scaffold", remoteName: "main", gone: false },
    { name: "wip", remoteName: "", gone: false },
  ],
};

const index = indexBranchWeb(links, [pull("feat/os", 168), pull("feat/merge", 175), pull("fix/ime", 129)]);

describe("branchWeb", () => {
  it("links nothing without a GitHub or GitLab origin", () => {
    expect(indexBranchWeb({ kind: "", repoUrl: "", local: [] }, [])).toBeNull();
    expect(branchWeb(branch("main"), null)).toBeNull();
  });

  it("opens a pushed branch and its pull request", () => {
    expect(branchWeb(branch("feat/os"), index)).toEqual({
      kind: "github",
      branchUrl: "https://github.com/acme/app/tree/feat/os",
      remoteName: "feat/os",
      missing: null,
      pr: pull("feat/os", 168),
    });
    expect(branchWeb(branch("main"), index)?.pr).toBeNull();
  });

  it("keeps the pull request of a branch deleted on GitHub", () => {
    const web = branchWeb(branch("feat/merge"), index);
    expect(web?.branchUrl).toBeNull();
    expect(web?.missing).toBe("gone");
    expect(web?.pr?.number).toBe(175);
  });

  it("finds an unpushed branch's pull request by its own name, and hides one with none", () => {
    expect(branchWeb(branch("fix/ime"), index)).toMatchObject({ missing: "notPushed", branchUrl: null, pr: { number: 129 } });
    expect(branchWeb(branch("wip"), index)).toBeNull();
  });

  it("opens the branch a local one tracks on origin", () => {
    expect(branchWeb(branch("fix/scaffold"), index)?.branchUrl).toBe("https://github.com/acme/app/tree/main");
  });

  it("links origin's remote rows and leaves other remotes alone", () => {
    expect(branchWeb(branch("release-2026-04", "origin"), index)?.branchUrl).toBe(
      "https://github.com/acme/app/tree/release-2026-04",
    );
    expect(branchWeb(branch("feat/x", "upstream"), index)).toBeNull();
  });
});

describe("branchPageUrl", () => {
  it("uses GitLab's path and escapes each part of the name", () => {
    expect(branchPageUrl("gitlab", "https://gitlab.com/acme/app", "feat/a#1")).toBe(
      "https://gitlab.com/acme/app/-/tree/feat/a%231",
    );
  });
});
