// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const git = vi.hoisted(() => ({
  GitStatus: vi.fn(),
  ListBranches: vi.fn(),
  GitDefaultBranch: vi.fn(async () => "main"),
  GitCommitCount: vi.fn(async () => 0),
  OpenIssues: vi.fn(),
  ReadIssue: vi.fn(),
}));
const never = vi.hoisted(() => () => new Promise(() => {}));
vi.mock("../../bridge/commands", () =>
  new Proxy({}, {
    has: () => true,
    get: (_t, prop) => (prop === "then" ? undefined : (git[prop as keyof typeof git] ?? never)),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : () => () => {}) }));

import type { DuplicateDraft } from "../duplicateDraft";
import type { OpenIssue } from "../issues";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { BulkDuplicateDialog, type BulkDuplicateOptions } from "./BulkDuplicateDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const project = {
  name: "shop",
  root: "/src/shop",
  actions: [{ name: "claude", label: "Claude", cmd: "claude" }],
} as unknown as ProjectInfo;
const issue: OpenIssue = {
  number: 431,
  title: "Retry failed webhooks",
  url: "https://github.com/acme/shop/issues/431",
  author: "dev",
  labels: [],
  branch: "431-retry-failed-webhooks",
};

let host: HTMLDivElement;
let root: Root;
const confirmed = vi.fn<(count: number, opts: BulkDuplicateOptions, draft: DuplicateDraft) => void>();
const canceled = vi.fn();

const render = (props: Partial<Parameters<typeof BulkDuplicateDialog>[0]> = {}) =>
  act(async () =>
    root.render(
      <BulkDuplicateDialog
        open
        project={project}
        mode="worktree"
        folderNames={[]}
        onCancel={canceled}
        onConfirm={confirmed}
        {...props}
      />,
    ),
  );
const one = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const button = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.trim().startsWith(text))!;
const buttons = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].filter((b) => b.textContent === text);
const start = () => one<HTMLButtonElement>('button[aria-label^="Start from"]');
const label = () => one<HTMLInputElement>('input[aria-label="Label"]');
const about = () => one<HTMLTextAreaElement>('textarea[aria-label="About"]');
const prompt = () => one<HTMLElement>('[role="textbox"]');
const click = (el: HTMLElement) => act(async () => el.click());
const press = (key: string) =>
  act(async () => {
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
const type = (el: HTMLInputElement | HTMLTextAreaElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
const branches = [
  { name: "feat/billing", committerDate: 3, remote: "" },
  { name: "main", committerDate: 2, remote: "" },
  { name: "theirs", committerDate: 1, remote: "origin" },
];
const on = (status: object) =>
  git.GitStatus.mockResolvedValue({ isGitRepo: true, branch: "feat/billing", detached: false, behind: 0, ...status });
const pickFirstIssue = async () => {
  await click(button("From issue…"));
  await press("Enter");
};

beforeEach(() => {
  confirmed.mockReset();
  canceled.mockReset();
  on({});
  git.ListBranches.mockResolvedValue(branches);
  git.OpenIssues.mockResolvedValue([issue]);
  git.ReadIssue.mockResolvedValue({ prompt: "Work on issue #431" });
  useAppStore.setState({ projects: [project] });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Start from", () => {
  it("begins on the branch the project is on, which isn't sent", async () => {
    await render();
    expect(start().textContent).toBe("feat/billing");
    expect(document.body.textContent).toContain("so its commits come along. Pick main for separate work.");
    await click(button("Create 1 worktree"));
    expect(confirmed.mock.calls[0][1].from).toBeUndefined();
  });

  it("takes the branch picked with Return, creating nothing yet and keeping the keyboard", async () => {
    await render();
    await click(start());
    await type(one<HTMLInputElement>('input[placeholder="Search branches"]'), "theirs");
    await press("Enter");
    expect(confirmed).not.toHaveBeenCalled();
    expect(start().textContent).toBe("origin/theirs");
    expect(document.activeElement).toBe(start());
    await click(button("Create 1 worktree"));
    expect(confirmed.mock.calls[0][1].from).toBe("origin/theirs");
  });

  it("can't be used before anything is committed", async () => {
    on({ branch: "main" });
    git.ListBranches.mockResolvedValue([]);
    await render();
    expect(start().disabled).toBe(true);
    expect(document.body.textContent).toContain("Nothing is committed here yet");
  });
});

describe("an issue picked by keyboard", () => {
  it("puts the cursor in the prompt, and its removal puts it back on From issue…", async () => {
    await render();
    await pickFirstIssue();
    expect(prompt().textContent).toContain("Work on issue #431");
    expect(document.activeElement).toBe(prompt());

    await click(one<HTMLButtonElement>('button[aria-label="Don\'t start from this issue"]'));
    expect(document.activeElement).toBe(button("From issue…"));
    expect(prompt().textContent).toBe("");
  });

  it("focuses the button that removes it when there is no prompt", async () => {
    await render({ project: { ...project, actions: [] } as unknown as ProjectInfo });
    await pickFirstIssue();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Don't start from this issue");
    await press("Escape");
    expect(canceled).toHaveBeenCalled();
  });

  it("leaves the keyboard where it was moved while the issue was read", async () => {
    let read = (_: unknown) => {};
    git.ReadIssue.mockReturnValue(new Promise((resolve) => (read = resolve)));
    await render();
    await pickFirstIssue();
    act(() => about().focus());
    await act(async () => read({ prompt: "Work on issue #431" }));
    expect(document.activeElement).toBe(about());
  });
});

describe("naming after the issue", () => {
  it("fills what wasn't typed in, and takes it back with the issue", async () => {
    await render();
    const before = label().value;
    await pickFirstIssue();
    expect(label().value).toBe("#431 Retry failed webhooks");
    expect(about().value).toBe(issue.url);
    expect(document.body.textContent).toContain("Named after the issue, with its link in the About.");
    await type(about(), "For the launch");
    expect(document.body.textContent).not.toContain("Named after the issue");
    await click(one<HTMLButtonElement>('button[aria-label="Don\'t start from this issue"]'));
    expect(label().value).toBe(before);
    expect(about().value).toBe("For the launch");
  });
});

describe("a request that made nothing", () => {
  it("comes back as it was, without reading the issue again", async () => {
    await render();
    await click(start());
    await click(buttons("main")[0]);
    await pickFirstIssue();
    await type(label(), "Webhooks");
    await click(button("Create worktree and start Claude Code"));
    const [, asked, draft] = confirmed.mock.lastCall!;
    expect(asked.from).toBe("main");

    await render({ open: false });
    git.ReadIssue.mockClear();
    await render({ draft });
    expect(label().value).toBe("Webhooks");
    expect(about().value).toBe(issue.url);
    expect(start().textContent).toBe("main");
    await click(button("Create worktree and start Claude Code"));
    expect(confirmed.mock.lastCall![1]).toEqual(asked);
    expect(git.ReadIssue).not.toHaveBeenCalled();
  });
});
