// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  changed: vi.fn(),
  log: vi.fn(),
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
}));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {}, BrowserOpenURL: () => {} }));
vi.mock("../hooks/useAIPicker", () => ({ useAIPicker: () => ({ anyAvailable: false, aiCLIs: {} }), aiRunPick: vi.fn() }));
vi.mock("./CommitModal", () => ({
  CommitModal: (props: typeof mocks.commit) => {
    mocks.commit = props;
    return null;
  },
}));

import { PRModal } from "./PRModal";

let container: HTMLDivElement;
let root: Root;

const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);
const text = () => document.body.textContent ?? "";
const title = () => document.querySelector<HTMLTextAreaElement>('[aria-label="Pull Request title"]')!;
const files = (count: number) => Array.from({ length: count }, (_, i) => ({ path: `f${i}.ts`, status: "modified" }));

async function show() {
  await act(async () =>
    root.render(
      <PRModal open projectName="api" projectPath="/p" currentBranch="feat/x" onClose={() => {}} onCreated={() => {}} />,
    ),
  );
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.log.mockResolvedValue([]);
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
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(title(), "Resume the job");
      title().dispatchEvent(new Event("input", { bubbles: true }));
    });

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
