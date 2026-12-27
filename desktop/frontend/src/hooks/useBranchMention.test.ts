import { expect, it } from "vitest";
import type { BranchBase } from "../components/files/useBranchChanges";
import { branchRow } from "./useBranchMention";

const base: BranchBase = { rev: "abc", name: "main", range: "since", commits: 3 };

it("says how much the branch changed and what it is compared with", () => {
  expect(branchRow(base, 8)).toMatchObject({ kind: "branch-diff", detail: "3 commits since main, 8 files" });
});

it("is not there on the default branch, or with nothing of its own", () => {
  expect(branchRow({ ...base, range: "unpushed", name: "origin/main" }, 8)).toBeNull();
  expect(branchRow({ ...base, commits: 0 }, 0)).toBeNull();
  expect(branchRow(null, 0)).toBeNull();
});
