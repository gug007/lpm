// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ uncommitted: 2, open: vi.fn(), pr: vi.fn(), createPR: vi.fn() }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, BrowserOpenURL: mocks.open }));
vi.mock("../../bridge/commands", async (original) => {
  const all = await original<Record<string, unknown>>();
  return {
    ...Object.fromEntries(Object.keys(all).map((name) => [name, () => Promise.resolve(null)])),
    BranchPullRequest: mocks.pr,
    GitStatus: () =>
      Promise.resolve({ isGitRepo: true, branch: "feat/x", uncommitted: mocks.uncommitted, ahead: 0, behind: 0 }),
  };
});

import { useAppStore } from "../store/app";
import { useBranchPr } from "../store/branchPr";
import { ProjectGitSubmenu } from "./ProjectGitSubmenu";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mocks.uncommitted = 2;
  mocks.pr.mockReset().mockResolvedValue(null);
  mocks.open.mockReset();
  mocks.createPR.mockReset();
  useBranchPr.setState({ entries: {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function show() {
  const onClose = vi.fn();
  const none = () => {};
  await act(async () =>
    root.render(
      <ProjectGitSubmenu
        projectPath="/shop"
        projectName="shop"
        autoPull={false}
        onCommit={none}
        onCreatePR={mocks.createPR}
        onSwitchBranch={none}
        onHistory={none}
        onDiscardAll={none}
        onClose={onClose}
      />,
    ),
  );
  await act(async () => container.querySelector<HTMLElement>("button")!.click());
  const items = [...document.querySelectorAll<HTMLButtonElement>("button")].slice(1);
  return { onClose, items };
}

it("starts with the changes, and opens the project on them", async () => {
  const { onClose, items } = await show();
  expect(items[0].textContent).toContain("Review changes");
  await act(async () => items[0].click());
  expect(useAppStore.getState().pendingDetailView).toMatchObject({ projectName: "shop", view: "changes" });
  expect(onClose).toHaveBeenCalledOnce();
});

it("has nothing to review without changes", async () => {
  mocks.uncommitted = 0;
  const { items } = await show();
  expect(items[0].disabled).toBe(true);
});

const labelled = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label);

it("opens the branch's pull request once it's known, in place of creating one", async () => {
  let answer = (_: unknown) => {};
  mocks.pr.mockReturnValue(new Promise((done) => (answer = done)));
  await show();
  expect(labelled("Create PR…")).toBeDefined();
  await act(async () => answer({ number: 42, title: "Trial", url: "https://x/pull/42", state: "OPEN" }));
  expect(labelled("Create PR…")).toBeUndefined();
  await act(async () => labelled("Open PR #42")!.click());
  expect(mocks.open).toHaveBeenCalledWith("https://x/pull/42");
  expect(mocks.createPR).not.toHaveBeenCalled();
});

it("creates one when the last was merged", async () => {
  mocks.pr.mockResolvedValue({ number: 41, title: "Old", url: "https://x/pull/41", state: "MERGED" });
  await show();
  await act(async () => labelled("Create PR…")!.click());
  expect(mocks.createPR).toHaveBeenCalledOnce();
});
