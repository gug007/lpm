// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UnsavedWork } from "../unsavedWork";
import type { ProjectInfo } from "../types";

const disk = vi.hoisted(() => ({ work: null as unknown, pr: null as unknown }));
vi.mock("../unsavedWork", async (original) => ({
  ...(await original<object>()),
  loadUnsavedWork: async () => {
    const work = await disk.work;
    if (work === "offline") throw "not connected";
    return work;
  },
}));
vi.mock("../../bridge/commands", () => ({ BranchPullRequest: async () => disk.pr }));
vi.mock("../hooks/useCopyCleanup", () => ({ useCopyCleanup: () => "" }));
const app = vi.hoisted(() => ({ projects: [] as unknown[], removeProject: vi.fn() }));
vi.mock("../store/app", () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick(app) }));
const review = vi.hoisted(() => ({ requested: 0 }));
vi.mock("./todos/TodoReviewModal", () => ({
  requestTodoReview: () => void (review.requested += 1),
  useForgetClosedReview: () => {},
  TodoReviewModal: ({ title, onClose }: { title: string; onClose: () => void }) => (
    <button onClick={onClose}>{title}</button>
  ),
}));

import { DeleteCopyDialog } from "./DeleteCopyDialog";

const COPY = { name: "shop-2", root: "/shop-2", parentName: "shop", worktree: true } as ProjectInfo;
const work = (more: Partial<UnsavedWork> = {}): UnsavedWork => ({
  changed: 0,
  untracked: 0,
  unpushed: 0,
  base: null,
  onlyHere: { commits: 4, offHead: 0, stashes: 0, head: "abc", ignored: [] },
  ...more,
});
const MERGED = { number: 41, state: "MERGED", headMerged: true };

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement;
const keep = () => document.querySelector<HTMLInputElement>("input[type=checkbox]");
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  disk.work = work();
  disk.pr = null;
  review.requested = 0;
  app.projects = [{ name: "shop", label: "saas-app", root: "/shop" }, COPY];
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

const show = (copy = COPY) =>
  act(async () => root.render(<DeleteCopyDialog copy={copy} label="shop-2" onClose={onClose} />));

async function text(copy = COPY) {
  await show(copy);
  await settle();
  return document.body.textContent ?? "";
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

it("holds Delete until the check is over", async () => {
  let finish!: (work: UnsavedWork) => void;
  disk.work = new Promise((r) => (finish = r));
  await show();
  expect(button("Checking…").disabled).toBe(true);
  act(() => button("Cancel").click());
  expect(onClose).toHaveBeenCalledOnce();
  finish(work({ changed: 1 }));
  await settle();
  act(() => button("Delete").click());
  expect(app.removeProject).toHaveBeenCalledWith("shop-2", false);
});

it("holds Delete for ten seconds at most", async () => {
  vi.useFakeTimers();
  disk.work = new Promise(() => {});
  await show();
  await act(async () => vi.advanceTimersByTime(9_900));
  expect(button("Checking…").disabled).toBe(true);
  await act(async () => vi.advanceTimersByTime(200));
  expect(button("Delete").disabled).toBe(false);
  expect(document.body.textContent).toContain("Still checking for unsaved work…");
});

it("lets a copy that couldn't be checked be deleted", async () => {
  disk.work = "offline";
  await text();
  expect(button("Delete").disabled).toBe(false);
});

it("says which agent is still working there", async () => {
  const busy = {
    ...COPY,
    statusEntries: [{ key: "claude_code_1", value: "Running", paneID: "t", timestamp: Date.now() - 181_000, priority: 0 }],
  } as unknown as ProjectInfo;
  app.projects = [busy];
  expect(await text()).toContain("Claude Code has worked here for 3\u00a0min. Deleting stops it.");
  app.projects = [COPY];
  expect(await text()).not.toContain("Deleting stops it");
});

it("opens the changes of a copy that has some, and looks again after", async () => {
  expect(await text()).not.toContain("Review changes");
  act(() => root.render(null));
  disk.work = work({ changed: 1, changedPaths: ["a.ts"] });
  await text();
  act(() => button("Review changes").click());
  expect(review.requested).toBe(1);
  disk.work = work({ changed: 2, changedPaths: ["a.ts", "b.ts"] });
  act(() => button("Changes in shop-2").click());
  expect(button("Changes in shop-2")).toBeUndefined();
  expect(document.body.textContent).toContain("1 changed file not committed");
  await settle();
  expect(document.body.textContent).toContain("2 changed files not committed");
  expect(app.removeProject).not.toHaveBeenCalled();
});

it("lists ignored files the original doesn't have the same", async () => {
  disk.work = work({ onlyHere: { commits: 0, offHead: 0, head: "abc", ignored: [".env.local"] } });
  expect(await text()).toContain("Work that exists only here:1 ignored file differs from saas-app's.env.local");
});

describe("a worktree's branch", () => {
  const branch = (more: object) => work({ onlyHere: { commits: 2, offHead: 0, head: "abc", branch: "lpm/shop-2", ignored: [], ...more } });

  it("stays by itself when it has commits found nowhere else", async () => {
    disk.work = branch({});
    const said = await text();
    expect(said).toContain("Keep its branch lpm/shop-22 commits found nowhere else stay in saas-app.");
    expect(said).toContain("Its worktree folder and everything inside it are permanently deleted.");
    expect(said).not.toContain("exists only here");
    act(() => button("Delete").click());
    expect(app.removeProject).toHaveBeenCalledWith("shop-2", true);
  });

  it("goes with a warning when it's unticked", async () => {
    disk.work = branch({});
    await text();
    act(() => keep()!.click());
    expect(document.body.textContent).toContain("Work that exists only here:2 commits found nowhere else");
    act(() => button("Delete").click());
    expect(app.removeProject).toHaveBeenCalledWith("shop-2", false);
  });

  it("goes by itself when its commits are somewhere else too", async () => {
    disk.work = branch({ commits: 0 });
    await text();
    expect(keep()!.checked).toBe(false);
    act(() => root.render(null));
    disk.pr = MERGED;
    disk.work = branch({});
    expect(await text()).toContain("Nothing is lost.");
    expect(keep()!.checked).toBe(false);
  });

  it("stays while nobody can say whether its commits are merged", async () => {
    vi.useFakeTimers();
    disk.pr = new Promise(() => {});
    disk.work = branch({});
    await show();
    await act(async () => vi.advanceTimersByTime(10_100));
    expect(keep()!.checked).toBe(true);
    expect(document.body.textContent).not.toContain("Checking whether");
    act(() => button("Delete").click());
    expect(app.removeProject).toHaveBeenCalledWith("shop-2", true);
  });

  it("says that its commits are still looked up once it would go", async () => {
    disk.pr = new Promise(() => {});
    disk.work = branch({});
    await text();
    act(() => keep()!.click());
    expect(document.body.textContent).toContain("Checking whether its 2 commits are merged…");
  });

  it("doesn't hide files and commits that go all the same", async () => {
    disk.work = { ...branch({ commits: 3, offBranch: 1 }), changed: 1, changedPaths: ["a.ts"] };
    const said = await text();
    expect(keep()!.checked).toBe(true);
    expect(said).toContain("1 changed file not committed");
    expect(said).toContain("1 commit found nowhere else");
    expect(said).toContain("2 commits found nowhere else stay in saas-app.");
  });

  it("isn't asked about where there is none", async () => {
    await text({ ...COPY, worktree: false });
    expect(keep()).toBeNull();
  });
});
