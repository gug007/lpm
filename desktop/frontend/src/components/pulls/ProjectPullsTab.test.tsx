// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectPull, ProjectPulls } from "../../pulls";
import type { ProjectInfo } from "../../types";

const mocks = vi.hoisted(() => ({ open: vi.fn(), read: vi.fn(), run: vi.fn(), duplicate: vi.fn() }));
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: mocks.open, EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  ProjectPullRequests: mocks.read,
}));

import { useAppStore } from "../../store/app";
import { usePulls } from "../../store/pulls";
import { ProjectPullsTab } from "./ProjectPullsTab";

const pull = (number: number, extra: Partial<ProjectPull> = {}): ProjectPull => ({
  number,
  title: `Change ${number}`,
  url: `https://github.com/o/r/pull/${number}`,
  author: "maria",
  branch: `feat/${number}`,
  isDraft: false,
  fromFork: false,
  createdAt: 1_776_157_200,
  checks: { failed: 0, pending: 0, passed: 3 },
  openComments: 0,
  reviewRequested: false,
  mine: false,
  checkedOutIn: null,
  ...extra,
});
const listOf = (pulls: ProjectPull[], extra: Partial<ProjectPulls> = {}): ProjectPulls => ({
  problem: null,
  pulls,
  total: pulls.length,
  canCheckOut: true,
  ...extra,
});
const projectsNamed = (...names: string[]) =>
  useAppStore.setState({ projects: names.map((name) => ({ name }) as ProjectInfo) });

type Duplicate = ReturnType<typeof useAppStore.getState>["bulkDuplicate"];
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  projectsNamed("app");
  useAppStore.setState({ bulkDuplicate: mocks.duplicate as unknown as Duplicate });
  usePulls.setState({ projects: {} });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const mock of Object.values(mocks)) mock.mockReset();
});

const show = (visible = true) =>
  act(async () =>
    root.render(<ProjectPullsTab projectName="app" projectRoot="/app" visible={visible} onRunCommand={mocks.run} />),
  );
const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const click = (name: string) => act(async () => button(name)!.click());

describe("ProjectPullsTab", () => {
  it("reads nothing until it's shown, then groups what's open", async () => {
    mocks.read.mockResolvedValue(
      listOf([pull(64, { fromFork: true }), pull(57, { reviewRequested: true, openComments: 2 }), pull(42, { mine: true })]),
    );
    await show(false);
    expect(mocks.read).not.toHaveBeenCalled();
    await show();
    expect(mocks.read).toHaveBeenCalledWith("app", "/app", false);
    const heads = [...container.querySelectorAll("section > button")].map((b) => b.textContent);
    expect(heads).toEqual(["Waiting for your review1", "Yours1", "Everyone else's1"]);
    expect(container.textContent).toContain("3 open");
    expect(container.textContent).toContain("2 open comments");
    expect(container.textContent).toContain("Fork");
  });

  it("folds a group, and opens a title on GitHub", async () => {
    mocks.read.mockResolvedValue(listOf([pull(57, { reviewRequested: true })]));
    await show();
    await click("Change 57");
    expect(mocks.open).toHaveBeenCalledWith("https://github.com/o/r/pull/57");
    await click("Waiting for your review1");
    expect(button("Change 57")).toBeUndefined();
  });

  it("checks one out, then opens the copy until it's removed", async () => {
    mocks.read.mockResolvedValue(listOf([pull(57)]));
    let finish = () => {};
    mocks.duplicate.mockImplementation((_name, _count, opts) => {
      expect(opts).toMatchObject({ mode: "worktree", keepSelection: true, pull: { number: 57 } });
      return new Promise<void>((done) => {
        finish = () => {
          projectsNamed("app", "app-pr57");
          opts.onCreated("app-pr57");
          done();
        };
      });
    });
    await show();
    await click("Check out #57");
    expect(container.textContent).toContain("Checking out…");
    await act(async () => finish());
    await click("Open #57");
    expect(useAppStore.getState().selected).toBe("app-pr57");

    act(() => projectsNamed("app"));
    expect(button("Check out #57")).toBeDefined();
  });

  it("says in the row why a checkout failed, and tries again", async () => {
    mocks.read.mockResolvedValue(listOf([pull(38)]));
    mocks.duplicate.mockImplementation(async (_name, _count, opts) => opts.onFailed("feat/38 is already checked out"));
    await show();
    await click("Check out #38");
    expect(container.querySelector('[role="alert"]')!.textContent).toBe("feat/38 is already checked out");
    await click("Try again to check out #38");
    expect(mocks.duplicate).toHaveBeenCalledTimes(2);
  });

  it("says when the project itself is on the branch, and offers no checkout where there can't be one", async () => {
    mocks.read.mockResolvedValue(listOf([pull(57), pull(42, { checkedOutIn: "app" })], { canCheckOut: false }));
    await show();
    expect(container.textContent).toContain("You're on it");
    expect(button("Check out #57")).toBeUndefined();
  });

  it("keeps the list it has when a refresh fails", async () => {
    mocks.read.mockResolvedValueOnce(listOf([pull(57)]));
    await show();
    mocks.read.mockRejectedValueOnce("error connecting to api.github.com");
    await click("Refresh pull requests");
    expect(mocks.read).toHaveBeenLastCalledWith("app", "/app", true);
    expect(container.textContent).toContain("Couldn't refresh. error connecting to api.github.com");
    expect(button("Change 57")).toBeDefined();
  });

  it("offers to sign the GitHub CLI in", async () => {
    mocks.read.mockResolvedValue(listOf([], { problem: "signedOut", canCheckOut: false }));
    await show();
    await click("Sign in to GitHub");
    expect(mocks.run).toHaveBeenCalledWith("gh auth login");
  });

  it("links to the rest when there are more than it lists", async () => {
    mocks.read.mockResolvedValue(listOf([pull(57)], { total: 80 }));
    await show();
    await click("See all 80 on GitHub");
    expect(mocks.open).toHaveBeenCalledWith("https://github.com/o/r/pulls");
  });
});
