// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectPull, ProjectPulls } from "../../pulls";
import type { ProjectInfo } from "../../types";

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  read: vi.fn(),
  run: vi.fn(),
  duplicate: vi.fn(),
  start: vi.fn(),
  changes: vi.fn(),
}));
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

type App = ReturnType<typeof useAppStore.getState>;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  projectsNamed("app");
  useAppStore.setState({
    bulkDuplicate: mocks.duplicate as unknown as App["bulkDuplicate"],
    triggerRemoteAction: mocks.start as unknown as App["triggerRemoteAction"],
  });
  usePulls.setState({ projects: {}, way: "ask" });
  localStorage.clear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  for (const mock of Object.values(mocks)) mock.mockReset();
});

const show = (visible = true) =>
  act(async () =>
    root.render(
      <ProjectPullsTab
        projectName="app"
        projectRoot="/app"
        visible={visible}
        onRunCommand={mocks.run}
        onRead={mocks.changes}
      />,
    ),
  );
const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
const click = (name: string) => act(async () => button(name)!.click());
const menu = () => container.querySelector("[data-context-menu]");
const ways = () => [...(menu()?.querySelectorAll("button") ?? [])].map((b) => b.querySelector("span > span")!.textContent);
const pick = async (number: number, way: string) => {
  await click(`More ways to open #${number}`);
  await act(async () => menu()!.querySelectorAll("button")[ways().indexOf(way)].click());
};
const note = () => container.querySelector('li [role="status"]')?.textContent;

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

  it("says how much each one changes, and nothing when that isn't known", async () => {
    mocks.read.mockResolvedValue(
      listOf([
        pull(57, { changedFiles: 3, additions: 1240, deletions: 2 }),
        pull(58, { changedFiles: 1, additions: 0, deletions: 0 }),
        pull(59),
      ]),
    );
    await show();
    const rows = [...container.querySelectorAll("section li")].map((li) => li.textContent!);
    expect(rows[0]).toContain("+1240−2in 3 files");
    expect(rows[1]).toContain("Checks passed1 file");
    expect(rows[2]).not.toContain("file");
  });

  it("says what a review decided, and nothing while it waits", async () => {
    const review = (state: "approved" | "changes" | "waiting", by: string[] = []) => ({
      review: {
        state,
        approvedBy: state === "approved" ? by : [],
        changesBy: state === "changes" ? by : [],
        waitingOn: [],
      },
    });
    mocks.read.mockResolvedValue(
      listOf([
        pull(42, { mine: true, ...review("approved", ["sam"]) }),
        pull(38, { mine: true, ...review("changes", ["sam", "maria"]) }),
        pull(33, review("waiting")),
        pull(31, { isDraft: true, ...review("approved", ["sam"]) }),
        pull(30),
      ]),
    );
    await show();
    const rows = [...container.querySelectorAll("section li")];
    const verdict = (i: number) =>
      [...rows[i].querySelectorAll("span")].find((s) => /^(Approved|Changes requested)$/.test(s.textContent!));
    expect(rows[0].textContent).toContain("Checks passedApproved");
    expect(verdict(0)?.title).toBe("Approved by sam");
    expect(verdict(1)?.textContent).toBe("Changes requested");
    expect(verdict(1)?.title).toBe("sam, maria asked for changes");
    expect([2, 4].map(verdict)).toEqual([undefined, undefined]);
    expect(rows[3].textContent).toContain("Draft");
    expect(verdict(3)?.title).toBe("Approved by sam");
  });

  it("shows one built on another under it, with the place of each", async () => {
    mocks.read.mockResolvedValue(
      listOf([
        pull(62, { reviewRequested: true, stack: { place: 2, of: 3, on: 61, base: "feat/61" } }),
        pull(63, { mine: true, stack: { place: 3, of: 3, on: 62, base: "feat/62" } }),
        pull(61, { reviewRequested: true, stack: { place: 1, of: 3, base: "main" } }),
        pull(57, { reviewRequested: true }),
      ]),
    );
    await show();
    const rows = [...container.querySelectorAll("section li")].map((li) => li.textContent!);
    expect(rows.map((text) => text.match(/^#\d+/)![0])).toEqual(["#61", "#62", "#57", "#63"]);
    expect(rows[0]).toContain("1 of 3 · merges into main");
    expect(rows[1]).toContain("2 of 3 · on #61");
    expect(rows[2]).not.toContain(" of ");
    expect(rows[3]).toContain("3 of 3 · on #62");
  });

  it("folds a group, and opens a title on GitHub", async () => {
    mocks.read.mockResolvedValue(listOf([pull(57, { reviewRequested: true })]));
    await show();
    await click("Change 57");
    expect(mocks.open).toHaveBeenCalledWith("https://github.com/o/r/pull/57");
    await click("Waiting for your review1");
    expect(button("Change 57")).toBeUndefined();
  });

  it("asks about one in a new tab, without making anything", async () => {
    mocks.read.mockResolvedValue(listOf([pull(57)]));
    await show();
    await click("Ask #57");
    expect(mocks.duplicate).not.toHaveBeenCalled();
    const [project, , , , opts] = mocks.start.mock.calls[0];
    expect(project).toBe("app");
    expect(opts).toMatchObject({ focus: true, agent: { prompt: expect.stringContaining("gh pr diff 57") } });
    expect(note()).toBe("Opened a chat about #57 in a new tab. Nothing was created.");
  });

  it("doesn't say a chat opened when its action asks something first", async () => {
    mocks.read.mockResolvedValue(listOf([pull(57)]));
    projectsNamed("app");
    useAppStore.setState((s) => ({
      projects: s.projects.map((p) => ({ ...p, actions: [{ name: "claude", label: "Claude", cmd: "claude", type: "terminal", confirm: true }] })),
    }) as never);
    await show();
    await click("Ask #57");
    expect(mocks.start).toHaveBeenCalledWith("app", "claude", undefined, false, expect.anything());
    expect(note()).toBeUndefined();
  });

  it("lists every way, and leads each row with the last one picked", async () => {
    mocks.read.mockResolvedValue(listOf([pull(57, { changedFiles: 17, additions: 354, deletions: 182 }), pull(42)]));
    await show();
    await click("More ways to open #57");
    expect(ways()).toEqual([
      "Ask about it",
      "Review it",
      "Read the changes",
      "Continue in a worktree",
      "Continue in a duplicate",
    ]);
    expect(menu()!.textContent).toContain("17 files, +354 −182");
    await click("More ways to open #57");
    expect(menu()).toBeNull();

    await pick(57, "Read the changes");
    expect(menu()).toBeNull();
    expect(mocks.changes).toHaveBeenCalledWith(expect.objectContaining({ number: 57 }));
    expect(button("Read #42")).toBeDefined();
    await click("Read #42");
    expect(mocks.changes).toHaveBeenLastCalledWith(expect.objectContaining({ number: 42 }));
  });

  it("continues in a worktree, then opens the copy until it's removed", async () => {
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
    await pick(57, "Continue in a worktree");
    expect(container.textContent).toContain("Checking out…");
    await act(async () => finish());
    expect(note()).toBe("Made the worktree app-pr57 on this branch.");
    await click("More ways to open #57");
    expect(ways()).toEqual(["Ask about it", "Review it", "Read the changes", "Open app-pr57"]);
    await click("Open #57");
    expect(useAppStore.getState().selected).toBe("app-pr57");

    act(() => projectsNamed("app"));
    expect(button("Worktree #57")).toBeDefined();
  });

  it("says in the row why a duplicate failed, and tries that again", async () => {
    mocks.read.mockResolvedValue(listOf([pull(38)]));
    mocks.duplicate.mockImplementation(async (_name, _count, opts) => {
      expect(opts.mode).toBe("copy");
      opts.onFailed("no space left on device");
    });
    await show();
    await pick(38, "Continue in a duplicate");
    expect(container.querySelector('[role="alert"]')!.textContent).toBe("no space left on device");
    await click("Try again: Duplicate #38");
    expect(mocks.duplicate).toHaveBeenCalledTimes(2);
    await pick(38, "Review it");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(note()).toBe("Reviewing #38 in a new tab. Nothing was created.");
  });

  it("offers no copy of a branch the project is on, or where there can't be one", async () => {
    usePulls.setState({ way: "worktree" });
    mocks.read.mockResolvedValue(listOf([pull(57), pull(42, { checkedOutIn: "app" })], { canCheckOut: false }));
    await show();
    expect(container.textContent).toContain("You're on it");
    for (const number of [57, 42]) {
      expect(button(`Ask #${number}`)).toBeDefined();
      await click(`More ways to open #${number}`);
      expect(ways()).toEqual(["Ask about it", "Review it", "Read the changes"]);
      await click(`More ways to open #${number}`);
    }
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
