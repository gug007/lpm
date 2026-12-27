// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "../../bridge/models";

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  web: null as import("../branchWeb").BranchWebIndex | null,
}));

vi.mock("../hooks/useBranchSearch", () => ({ useBranchSearch: () => null }));
vi.mock("../hooks/useBranchWeb", () => ({ useBranchWeb: () => mocks.web }));
vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: (url: string) => mocks.open(url) }));

import { indexBranchWeb } from "../branchWeb";
import { BranchSearchMenu } from "./BranchSearchMenu";

const b = (name: string, remote?: string) =>
  ({ name, committerDate: 0, ...(remote ? { remote } : {}) }) as main.Branch;

const BRANCHES = [b("main"), b("feat-login"), b("feat-api", "origin")];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  mocks.web = null;
  mocks.open.mockReset();
});

function render(busyAgents: string[] = []) {
  const props = {
    onCheckout: vi.fn(),
    onCreate: vi.fn(),
    onRename: vi.fn(async () => true),
    onDelete: vi.fn(),
    onRemoveRemote: vi.fn(),
    onCopyName: vi.fn(async () => true),
    onNewBranch: vi.fn(),
  };
  act(() =>
    root.render(
      <BranchSearchMenu
        projectPath="/tmp/web"
        branches={BRANCHES}
        current="main"
        uncommitted={0}
        busy={false}
        pruning={false}
        busyAgents={busyAgents}
        {...props}
      />,
    ),
  );
  const input = container.querySelector("input")!;
  return { input, ...props };
}

function type(input: HTMLInputElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  act(() => {
    setValue.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function press(input: HTMLInputElement, key: string, init: KeyboardEventInit = {}) {
  act(() => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));
  });
}

const captions = () =>
  [...container.querySelectorAll("span")].map((s) => s.textContent).filter((t) => t === "Local" || t === "Remote");

describe("BranchSearchMenu", () => {
  it("names the agents working on the files a switch would change", () => {
    render(["Claude"]);
    expect(container.textContent).toContain("Claude is working here. Switching changes its files.");
    render(["Claude", "Codex"]);
    expect(container.textContent).toContain("Claude and Codex are working here. Switching changes their files.");
    render();
    expect(container.textContent).not.toContain("working here");
  });

  it("keeps a pull request's number in view, apart from the buttons a hover brings", () => {
    mocks.web = indexBranchWeb(
      { kind: "github", repoUrl: "https://github.com/acme/web", local: [{ name: "feat-login", remoteName: "feat-login", gone: false }] },
      [{ branch: "feat-login", number: 7, url: "https://github.com/acme/web/pull/7", state: "MERGED", isDraft: false, title: "Login", others: [] }],
    );
    render();
    const row = container.querySelector('[data-branch-index="1"]')!;
    const number = [...row.querySelectorAll("button")].find((b) => b.textContent === "#7")!;
    const hidden = row.querySelector('[class*="opacity-0"]')!;
    expect(hidden.contains(number)).toBe(false);
    expect(hidden.compareDocumentPosition(number) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => number.click());
    expect(mocks.open).toHaveBeenLastCalledWith("https://github.com/acme/web/pull/7");
  });

  it("groups branches under Local and Remote", () => {
    render();
    expect(captions()).toEqual(["Local", "Remote"]);
  });

  it("creates the typed branch with ↵ when nothing matches", () => {
    const { input, onCreate, onCheckout } = render();
    type(input, "Fix Header");
    expect(container.textContent).toContain("Create branch fix-header from main");
    press(input, "Enter");
    expect(onCreate).toHaveBeenCalledWith("fix-header");
    expect(onCheckout).not.toHaveBeenCalled();
  });

  it("keeps ↵ on the first match and reaches the create row with ↑", () => {
    const { input, onCreate, onCheckout } = render();
    type(input, "feat");
    press(input, "Enter");
    expect(onCheckout).toHaveBeenCalledWith(BRANCHES[1]);
    press(input, "ArrowUp");
    press(input, "Enter");
    expect(onCreate).toHaveBeenCalledWith("feat");
  });

  it("offers no create row for an exact branch name", () => {
    const { input } = render();
    type(input, "feat-login");
    expect(container.textContent).not.toContain("Create branch");
  });

  it("acts on the highlighted branch from the keyboard", () => {
    const { input, onCopyName, onDelete, onRemoveRemote } = render();
    press(input, "ArrowDown");
    press(input, "c", { metaKey: true });
    expect(onCopyName).toHaveBeenCalledWith("feat-login");
    press(input, "Backspace", { metaKey: true });
    expect(onDelete).toHaveBeenCalledWith(BRANCHES[1]);
    press(input, "ArrowDown");
    press(input, "Backspace", { metaKey: true });
    expect(onRemoveRemote).toHaveBeenCalledWith(BRANCHES[2]);
    press(input, "ArrowUp");
    press(input, "r", { metaKey: true });
    const rename = container.querySelectorAll("input")[1];
    expect(rename?.value).toBe("feat-login");
  });

  it("turns the spaces of a new name into dashes, as creating a branch does", async () => {
    const { input, onRename } = render();
    press(input, "ArrowDown");
    press(input, "r", { metaKey: true });
    const rename = container.querySelectorAll("input")[1];
    type(rename, " Fix  the login ");
    await act(async () => press(rename, "Enter"));
    expect(onRename).toHaveBeenCalledWith(BRANCHES[1], "Fix-the-login");
  });

  it("opens the highlighted branch and its pull request on GitHub", () => {
    mocks.web = indexBranchWeb(
      {
        kind: "github",
        repoUrl: "https://github.com/acme/web",
        local: [
          { name: "main", remoteName: "main", gone: false },
          { name: "feat-login", remoteName: "feat-login", gone: false },
        ],
      },
      [{ branch: "feat-login", number: 7, url: "https://github.com/acme/web/pull/7", state: "OPEN", isDraft: false, title: "Login", others: [] }],
    );
    const { input } = render();
    press(input, "ArrowDown");
    press(input, "o", { metaKey: true });
    expect(mocks.open).toHaveBeenLastCalledWith("https://github.com/acme/web/tree/feat-login");
    press(input, "ø", { metaKey: true, altKey: true, code: "KeyO" });
    expect(mocks.open).toHaveBeenLastCalledWith("https://github.com/acme/web/pull/7");
    expect(container.querySelector('[data-branch-index="1"] [aria-label^="Open pull request #7"]')).not.toBeNull();
    expect(container.querySelector('[data-branch-index="0"] [aria-label^="Open pull request"]')).toBeNull();
  });

  it("confirms a copy on that row's own copy button", async () => {
    const { input, onCopyName } = render();
    press(input, "ArrowDown");
    press(input, "c", { metaKey: true });
    await act(async () => {});
    const copied = container.querySelectorAll('[title="Copied"]');
    expect(copied).toHaveLength(1);
    expect(copied[0].closest("[data-branch-index]")?.getAttribute("data-branch-index")).toBe("1");

    onCopyName.mockResolvedValueOnce(false);
    press(input, "ArrowDown");
    press(input, "c", { metaKey: true });
    await act(async () => {});
    expect(container.querySelector('[data-branch-index="2"] [title="Copied"]')).toBeNull();
  });

  it("never deletes the current branch", () => {
    const { input, onDelete } = render();
    press(input, "Backspace", { metaKey: true });
    expect(onDelete).not.toHaveBeenCalled();
  });
});
