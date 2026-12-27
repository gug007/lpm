// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  changed: vi.fn(),
  log: vi.fn(),
  create: vi.fn(),
  written: vi.fn(),
  ai: false,
  commit: { open: false, onClose: () => {}, onCommitted: () => {} },
}));
vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  GitDefaultBranch: vi.fn(async () => "main"),
  GitHostInfo: vi.fn(async () => ({ kind: "github", host: "github.com", cliFound: true })),
  ListBranches: vi.fn(async () => []),
  GitLogBranch: mocks.log,
  GitChangedFiles: mocks.changed,
  BranchIssue: vi.fn(async () => null),
  CreatePullRequest: mocks.create,
  GeneratePRTitle: mocks.written,
  GeneratePRDescription: mocks.written,
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {}, BrowserOpenURL: () => {} }));
vi.mock("../hooks/useAIPicker", () => ({
  useAIPicker: () => ({ anyAvailable: mocks.ai, aiCLIs: {} }),
  aiRunPick: () => ({ cli: "claude" }),
}));
vi.mock("./CommitModal", () => ({
  CommitModal: (props: typeof mocks.commit) => {
    mocks.commit = props;
    return null;
  },
}));

import { useSettingsStore } from "../store/settings";
import { PRModal } from "./PRModal";

let container: HTMLDivElement;
let root: Root;

const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);
const text = () => document.body.textContent ?? "";
const title = () => document.querySelector<HTMLTextAreaElement>('[aria-label="Pull Request title"]')!;
const description = () => document.querySelector<HTMLTextAreaElement>('[aria-label="Pull Request description"]')!;
const files = (count: number) => Array.from({ length: count }, (_, i) => ({ path: `f${i}.ts`, status: "modified" }));

async function show(branch = "feat/x", open = true) {
  await act(async () =>
    root.render(
      <PRModal
        open={open}
        projectName="api"
        projectPath="/p"
        currentBranch={branch}
        onClose={() => {}}
        onCreated={() => {}}
      />,
    ),
  );
}

function type(field: HTMLTextAreaElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.log.mockResolvedValue([]);
  mocks.ai = false;
  window.localStorage.clear();
  useSettingsStore.setState({ autoGeneratePRDescription: false });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("PRModal with uncommitted files", () => {
  it("says they'll be left out, commits them and comes back to the same title", async () => {
    mocks.changed.mockResolvedValue(files(2));
    await show();
    expect(text()).toContain("2 changed files aren't committed, so they won't be in this pull request.");
    type(title(), "Resume the job");

    act(() => button("Commit them")!.click());
    expect(mocks.commit.open).toBe(true);
    expect(document.querySelector('[role="dialog"]')!.parentElement!.className).toContain("invisible");

    mocks.changed.mockResolvedValue([]);
    mocks.log.mockResolvedValue([{ hash: "3f2a1c", subject: "Checkpoint the job", date: "now" }]);
    await act(async () => {
      mocks.commit.onCommitted();
      mocks.commit.onClose();
    });
    expect(mocks.commit.open).toBe(false);
    expect(document.querySelector('[role="dialog"]')!.parentElement!.className).not.toContain("invisible");
    expect(title().value).toBe("Resume the job");
    expect(text()).toContain("Checkpoint the job");
    expect(text()).not.toContain("committed, so");
  });

  it("counts one file as one, and says nothing with none", async () => {
    mocks.changed.mockResolvedValue(files(1));
    await show();
    expect(text()).toContain("1 changed file isn't committed, so it won't be in this pull request.");
    expect(button("Commit it")).toBeDefined();

    act(() => root.unmount());
    root = createRoot(container);
    mocks.changed.mockResolvedValue([]);
    await show();
    expect(text()).not.toContain("committed");
  });
});

describe("PRModal's draft", () => {
  const reopen = async (branch?: string) => {
    await show(branch, false);
    await show(branch);
  };
  beforeEach(() => mocks.changed.mockResolvedValue([]));

  it("comes back with its age on the same branch only, and Clear empties it", async () => {
    await show();
    expect(text()).not.toContain("Draft from");
    type(title(), "Resume the job");
    type(description(), "It stopped halfway.");
    expect(text()).not.toContain("Draft from");

    await reopen("feat/y");
    expect(title().value).toBe("");
    await reopen();
    expect([title().value, description().value]).toEqual(["Resume the job", "It stopped halfway."]);
    expect(text()).toContain("Draft from just now");

    act(() => button("Clear")!.click());
    expect([title().value, description().value]).toEqual(["", ""]);
    expect(text()).not.toContain("Draft from");
    await reopen();
    expect(title().value).toBe("");
  });

  it("is gone once the pull request exists", async () => {
    mocks.log.mockResolvedValue([{ hash: "3f2a1c", subject: "Resume", date: "now" }]);
    mocks.create.mockResolvedValue("https://github.com/o/r/pull/7");
    await show();
    type(title(), "Resume the job");
    await act(async () => button("Create PR")!.click());
    expect(mocks.create).toHaveBeenCalledOnce();
    await reopen();
    expect(title().value).toBe("");
  });

  it("isn't written over on opening, and what is written on opening isn't kept", async () => {
    mocks.ai = true;
    mocks.log.mockResolvedValue([{ hash: "3f2a1c", subject: "Resume", date: "now" }]);
    mocks.written.mockResolvedValue("Written by AI");
    useSettingsStore.setState({ autoGeneratePRDescription: true });
    await show();
    expect(title().value).toBe("Written by AI");
    expect(mocks.written).toHaveBeenCalledTimes(2);

    await reopen();
    expect(text()).not.toContain("Draft from");
    expect(mocks.written).toHaveBeenCalledTimes(4);

    type(title(), "Mine");
    await reopen();
    expect([title().value, description().value]).toEqual(["Mine", "Written by AI"]);
    expect(mocks.written).toHaveBeenCalledTimes(4);
  });
});
