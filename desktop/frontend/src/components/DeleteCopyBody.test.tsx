// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { UnsavedWork } from "../unsavedWork";
import type { ProjectInfo } from "../types";

const disk = vi.hoisted(() => ({ work: null as unknown, pr: null as unknown }));
vi.mock("../unsavedWork", async (original) => ({
  ...(await original<object>()),
  loadUnsavedWork: async () => {
    if (disk.work === "offline") throw "not connected";
    return disk.work;
  },
}));
vi.mock("../../bridge/commands", () => ({ BranchPullRequest: async () => disk.pr }));
vi.mock("../hooks/useCopyCleanup", () => ({ useCopyCleanup: () => "" }));

import { DeleteCopyBody } from "./DeleteCopyBody";

const COPY = { name: "shop-2", root: "/shop-2", parentName: "shop", worktree: true } as ProjectInfo;
const work = (more: Partial<UnsavedWork> = {}): UnsavedWork => ({
  changed: 0,
  untracked: 0,
  unpushed: 0,
  base: null,
  onlyHere: { commits: 4, offHead: 0, stashes: 0, head: "abc" },
  ...more,
});
const MERGED = { number: 41, state: "MERGED", headMerged: true };

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  root = createRoot(container);
  disk.work = work();
  disk.pr = null;
});

afterEach(() => act(() => root.unmount()));

async function text() {
  await act(async () => root.render(<DeleteCopyBody project={COPY} label="shop-2" />));
  await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  return container.textContent ?? "";
}

it("warns about commits no merged pull request has", async () => {
  expect(await text()).toContain("Work that exists only here:4 commits found nowhere else");
});

it("calms down once the pull request is merged with all of them", async () => {
  disk.pr = MERGED;
  const said = await text();
  expect(said).toContain("Pull request #41 is merged with all 4 commits. Nothing is lost.");
  expect(said).not.toContain("exists only here");
});

it("still warns when commits came after the merge", async () => {
  disk.pr = { ...MERGED, headMerged: false };
  const said = await text();
  expect(said).toContain("4 commits found nowhere else");
  expect(said).not.toContain("is merged");
});

it("keeps the red box for files, without saying nothing is lost", async () => {
  disk.pr = MERGED;
  disk.work = work({ changed: 1, changedPaths: ["src/lib/billing.ts"] });
  const said = await text();
  expect(said).toContain("1 changed file not committed");
  expect(said).toContain("Pull request #41 is merged with all 4 commits.");
  expect(said).not.toContain("Nothing is lost");
  expect(said).not.toContain("found nowhere else");
});

it("names the first five files of each kind", async () => {
  const paths = (dir: string, n: number) => Array.from({ length: n }, (_, i) => `${dir}/${i + 1}.ts`);
  disk.work = work({
    changed: 9,
    changedPaths: paths("src", 9),
    untracked: 2,
    untrackedPaths: paths("tmp", 2),
    onlyHere: { commits: 0, offHead: 0 },
  });
  const said = await text();
  expect(said).toContain("9 changed files not committedsrc/1.tssrc/2.tssrc/3.tssrc/4.tssrc/5.tsand 4 more");
  expect(said).toContain("2 untracked filestmp/1.tstmp/2.ts");
});

it("says so when the copy couldn't be checked", async () => {
  disk.work = "offline";
  expect(await text()).toContain("Couldn't check for unsaved work.");
});
