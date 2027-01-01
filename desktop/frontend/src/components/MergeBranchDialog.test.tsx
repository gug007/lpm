// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  GitCommitCount: vi.fn(),
  GitFetchAll: vi.fn(),
  GitMerge: vi.fn(),
  MergeTrial: vi.fn(),
}));

vi.mock("../../bridge/commands", () =>
  new Proxy(commands as Record<string, unknown>, {
    has: () => true,
    get: (t, prop: string) => (prop === "then" ? undefined : (t[prop] ?? vi.fn(() => Promise.resolve(null)))),
  }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {}, EventsEmit: () => {} }));
vi.mock("../notifications/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("../hooks/useAIPicker", () => ({ useAIPicker: () => ({ anyAvailable: false }) }));
vi.mock("../hooks/useMergeConflicts", () => ({
  useMergeConflicts: () => ({ state: null, reload: () => Promise.resolve({ merging: false, files: [] }) }),
}));

import { MergeBranchDialog } from "./MergeBranchDialog";

let container: HTMLDivElement;
let root: Root;
const onMerged = vi.fn();
const settle = (fn: () => unknown = () => {}) =>
  act(async () => {
    await fn();
    await new Promise((r) => setTimeout(r, 0));
  });
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement;
const body = () => document.querySelector("[data-modal-drag-handle]")!.nextElementSibling as HTMLElement;
let path = 0;
const show = () =>
  settle(() =>
    root.render(
      <MergeBranchDialog
        open
        projectName="app"
        projectPath={`/app${++path}`}
        currentBranch="main"
        branches={[{ name: "main" }, { name: "feat/invites" }, { name: "fix/login" }] as never}
        onClose={vi.fn()}
        onMerged={onMerged}
      />,
    ),
  );

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  commands.GitCommitCount.mockResolvedValue(3);
  commands.GitFetchAll.mockReturnValue(new Promise(() => {}));
  commands.GitMerge.mockResolvedValue(null);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("names the files that will conflict, and still merges", async () => {
  commands.MergeTrial.mockResolvedValue(["src/lib/billing.ts", "db/schema.rb"]);
  await show();
  expect(body().textContent).toContain("3 commits will be merged");
  expect(body().textContent).toContain("2 files will conflictbilling.ts, schema.rb");
  await settle(() => button("Merge").click());
  expect(commands.GitMerge).toHaveBeenCalledWith(expect.any(String), "feat/invites");
});

it("names two, by their folders when they share a name, and counts the rest", async () => {
  commands.MergeTrial.mockResolvedValue(["a/index.ts", "b/index.ts", "c.ts", "d.ts"]);
  await show();
  expect(body().textContent).toContain("4 files will conflicta/index.ts, b/index.ts and 2 more");
});

it("asks again for another branch and after the fetch", async () => {
  let fetched = () => {};
  commands.GitFetchAll.mockReturnValue(new Promise<void>((done) => (fetched = done)));
  commands.MergeTrial.mockReturnValue(new Promise(() => {}));
  await show();
  expect(body().textContent).toContain("Checking for conflicts…");
  commands.MergeTrial.mockResolvedValue([]);
  await settle(() => fetched());
  expect(body().textContent).toContain("No conflicts");
  await settle(() => button("feat/invites").click());
  await settle(() => button("fix/login").click());
  expect(commands.MergeTrial.mock.calls.map((call) => call[1])).toEqual(["feat/invites", "feat/invites", "fix/login"]);
});

it("leaves the line out when Git can't tell", async () => {
  commands.MergeTrial.mockResolvedValue(null);
  await show();
  expect(body().textContent).not.toMatch(/conflict/i);
  expect(button("Merge").disabled).toBe(false);
});

it("has nothing to press when everything is already in", async () => {
  commands.GitCommitCount.mockResolvedValue(0);
  await show();
  expect(body().textContent).toContain("Up to date");
  expect(commands.MergeTrial).not.toHaveBeenCalled();
  expect(button("Merge").disabled).toBe(true);
  await settle(() => body().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
  expect(commands.GitMerge).not.toHaveBeenCalled();
});
