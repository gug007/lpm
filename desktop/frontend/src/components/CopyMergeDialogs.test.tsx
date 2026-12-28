// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CopyMergeTarget } from "../hooks/useCopyMerge";
import type { ProjectInfo } from "../types";

const h = vi.hoisted(() => ({
  merge: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock("../../bridge/commands", () => ({ CopyMergeIntoOriginal: h.merge }));
const app = vi.hoisted(() => ({ projects: [] as unknown[], selectProject: vi.fn() }));
vi.mock("../store/app", () => ({
  useAppStore: Object.assign((pick: (s: unknown) => unknown) => pick(app), { getState: () => app }),
}));
vi.mock("../notifications/toast", () => ({ toast: { success: h.success, error: h.error } }));
vi.mock("./MergeBranchDialog", () => ({
  MergeBranchDialog: (p: { open: boolean; projectPath: string; currentBranch: string; onFinished: () => void }) =>
    p.open ? <button onClick={p.onFinished}>{`conflicts in ${p.projectPath} on ${p.currentBranch}`}</button> : null,
}));
vi.mock("./DeleteCopyDialog", () => ({ DeleteCopyDialog: ({ label }: { label: string }) => <p>{`Delete ${label}?`}</p> }));

import { CopyMergeDialogs } from "./CopyMergeDialogs";

const original = { name: "shop", root: "/shop", label: "Shop" } as ProjectInfo;
const copy = { name: "shop-a1", root: "/shop-a1", label: "Invoices", parentName: "shop", worktree: true } as ProjectInfo;
const look = { into: "main", commits: 2, uncommitted: 3, open: false };

let root: Root;
const onClose = vi.fn();
const text = () => document.body.textContent ?? "";
const press = (label: string) =>
  act(async () => [...document.querySelectorAll("button")].find((b) => b.textContent === label)!.click());

async function show(over: Partial<CopyMergeTarget["look"] & object> = {}) {
  const target: CopyMergeTarget = { copy, original, label: "Shop", look: { ...look, ...over }, error: null };
  await act(async () => root.render(<CopyMergeDialogs target={target} open onClose={onClose} onChanged={() => {}} />));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  h.merge.mockResolvedValue("merged");
  app.projects = [original, copy];
  const container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

it("says what moves, where to and what stays, then offers the next steps", async () => {
  await show();
  expect(text()).toContain("2 commits from this worktree go into main, the branch Shop is on.");
  expect(text()).toContain("3 files with changes that aren't committed stay in the worktree only.");

  await press("Merge");
  expect(h.merge).toHaveBeenCalledWith("shop-a1");
  expect(onClose).toHaveBeenCalled();
  const [title, { actions }] = h.success.mock.calls[0];
  expect(title).toBe("Merged Invoices into Shop");
  expect(actions.map((a: { label: string }) => a.label)).toEqual(["Open Shop", "Delete worktree"]);

  act(() => actions[0].onClick());
  expect(app.selectProject).toHaveBeenCalledWith("shop");
  act(() => actions[1].onClick());
  expect(text()).toContain("Delete Invoices?");
});

it("opens the original's conflicts, and offers the same steps once they're resolved", async () => {
  h.merge.mockResolvedValue("conflicts");
  await show();
  await press("Merge");
  expect(h.success).not.toHaveBeenCalled();
  await press("conflicts in /shop on main");
  expect(h.success).toHaveBeenCalledWith("Merged Invoices into Shop", expect.anything());
});

it("says why when Git refuses", async () => {
  h.merge.mockRejectedValue("Your local changes would be overwritten");
  await show();
  await press("Merge");
  expect(h.error).toHaveBeenCalledWith("Couldn't merge into Shop: Your local changes would be overwritten");
});

it("waits for a merge the original is in the middle of", async () => {
  await show({ open: true });
  expect(text()).toContain("Shop is in the middle of another merge.");
  const merge = [...document.querySelectorAll("button")].find((b) => b.textContent === "Merge");
  expect(merge?.disabled).toBe(true);
});
