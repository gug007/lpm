// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { useGitStatus } from "../hooks/useGitStatus";
import type { PullRequestInfo } from "../types";

vi.mock("../../bridge/commands", () =>
  new Proxy(
    {},
    {
      has: () => true,
      get: (_t, prop) => (prop === "then" ? undefined : vi.fn(() => Promise.resolve(null))),
    },
  ));
vi.mock("../../bridge/runtime", () =>
  new Proxy(
    {},
    {
      has: () => true,
      get: (_t, prop) => (prop === "then" ? undefined : vi.fn()),
    },
  ));
vi.mock("../hooks/useBranchSearch", () => ({ useBranchSearch: () => null }));
vi.mock("../hooks/useRecentCommits", () => ({ useRecentCommits: () => [] }));
vi.mock("../hooks/useAIPicker", () => ({ useAIPicker: () => ({ anyAvailable: false }) }));
vi.mock("./CreateBranchModal", () => ({ CreateBranchModal: () => null }));
vi.mock("./CommitModal", () => ({ CommitModal: () => null }));
vi.mock("./AutoPRModal", () => ({ AutoPRModal: () => null }));
vi.mock("./MergeBranchDialog", () => ({ MergeBranchDialog: () => null }));
vi.mock("./history/CommitHistoryModal", () => ({ CommitHistoryModal: () => null }));
vi.mock("./ui/ConfirmDialog", () => ({ ConfirmDialog: () => null }));

import { isMac } from "../platform";
import { useAppStore } from "../store/app";
import { useOverlayStore } from "../store/overlay";
import { BranchSwitcher } from "./BranchSwitcher";

const gitState = {
  status: { isGitRepo: true, branch: "main", uncommitted: 0, ahead: 0, behind: 0, hasUpstream: true },
  branches: [{ name: "main", committerDate: 0 }],
  diffStat: null,
  refresh: vi.fn(),
} as unknown as ReturnType<typeof useGitStatus>;

// A button close to the sidebar, where a 520px menu can't hang left from it.
const NEAR_SIDEBAR = { left: 300, right: 340, top: 760, bottom: 790 } as DOMRect;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(NEAR_SIDEBAR);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

function render(active = true) {
  act(() =>
    root.render(<BranchSwitcher projectName="web" projectPath="/tmp/web" gitState={gitState} active={active} onCreatePr={() => {}} />),
  );
}

const panel = () =>
  [...document.body.children].find((el) => (el as HTMLElement).style.position === "fixed") as
    | HTMLElement
    | undefined;
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true })));
const mouseDown = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })));
const openBranchMenu = () => click(container.querySelector('[aria-label="Switch branch"]')!);
const openCommitMenu = () => click([...container.querySelectorAll("button")].at(-1)!);

describe.each([
  { name: "branch", open: openBranchMenu, width: "520px", content: "Local" },
  { name: "commit", open: openCommitMenu, width: "320px", content: "Discard all changes" },
])("BranchSwitcher $name menu", ({ open, width, content }) => {
  it("draws outside the footer, so the pane can't clip it, and stays in the window", () => {
    render();
    open();
    expect(panel()?.textContent).toContain(content);
    expect(container.contains(panel()!)).toBe(false);
    expect(panel()?.style.width).toBe(width);
    expect(Number.parseFloat(panel()!.style.left)).toBeGreaterThanOrEqual(0);
  });

  it("stays open for a click inside it and closes for one outside", () => {
    render();
    open();
    mouseDown(panel()!.firstElementChild!);
    expect(panel()).toBeDefined();
    mouseDown(document.body);
    expect(panel()).toBeUndefined();
  });

  it("closes with its pane and hands the screen back to the in-pane browser", () => {
    render();
    open();
    expect(useOverlayStore.getState().count).toBe(1);
    render(false);
    expect(panel()).toBeUndefined();
    expect(useOverlayStore.getState().count).toBe(0);
    render(true);
    expect(panel()).toBeUndefined();
  });
});

describe("BranchSwitcher review", () => {
  const show = (uncommitted: number) => {
    const status = { ...gitState.status, uncommitted };
    act(() =>
      root.render(
        <BranchSwitcher projectName="web" projectPath="/tmp/web" gitState={{ ...gitState, status } as typeof gitState} onCreatePr={() => {}} />,
      ),
    );
    openCommitMenu();
    return panel()!.querySelector("button")!;
  };

  it("starts the menu with the changes, and opens the project on them", () => {
    const first = show(2);
    expect(first.textContent).toBe(`Review changes${isMac ? "⌘⇧R" : "Ctrl+Shift+R"}`);
    click(first);
    expect(useAppStore.getState().pendingDetailView).toMatchObject({ projectName: "web", view: "changes" });
    expect(panel()).toBeUndefined();
  });

  it("has nothing to review without changes", () => {
    expect(show(0).disabled).toBe(true);
  });
});

describe("BranchSwitcher publishing", () => {
  const show = (state: string | null) => {
    const status = { ...gitState.status, isGitRepo: true, branch: "feat", hasUpstream: false, hasRemote: true };
    act(() =>
      root.render(
        <BranchSwitcher
          projectName="web"
          projectPath="/tmp/web"
          gitState={{ ...gitState, status } as typeof gitState}
          pullRequest={state ? { number: 7, url: "", state, title: "Seven", isDraft: false } as PullRequestInfo : null}
          onCreatePr={() => {}}
        />,
      ),
    );
    return [...container.querySelectorAll("button")].some((b) => b.textContent?.includes("Publish"));
  };

  it("offers a branch the remote doesn't have, unless its pull request was merged", () => {
    expect(show(null)).toBe(true);
    expect(show("CLOSED")).toBe(true);
    expect(show("MERGED")).toBe(false);
  });
});
