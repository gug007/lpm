// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { groupRows, type DiskItem } from "../../diskItems";
import { NO_PICKS } from "../../diskPicks";
import { GROUPS, type DiskGroupId } from "../../diskGroups";
import { DiskConfirmDialog } from "./DiskConfirmDialog";

let container: HTMLElement;
let root: Root;
const onConfirm = vi.fn();

const ticked = (group: DiskGroupId): DiskItem => ({
  id: `${group}/1`,
  group,
  name: group,
  project: null,
  bytes: 1e9,
  usedAt: null,
  tick: true,
});

async function ask(...groups: DiskGroupId[]) {
  const rows = groupRows(groups.map(ticked), NO_PICKS);
  await act(async () => root.render(<DiskConfirmDialog open groups={rows} onCancel={vi.fn()} onConfirm={onConfirm} />));
  return document.body.textContent ?? "";
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("tells apart what comes back, what nobody misses, what stops working and what is gone", async () => {
  const said = await ask("build", "versions", "android", "folders");
  expect(said).toContain("Free up 4 GB?");
  expect(said).toContain("Comes back: build files. Your next build");
  expect(said).toContain("Not needed any more: old agent versions.");
  expect(said).toContain("Stops working: builds that need those Android parts");
  expect(said).toContain("This can't be restored:foldersEverything in it. The folder stays1 GB");
});

const press = (name: string) =>
  act(async () => [...document.body.querySelectorAll("button")].find((b) => b.textContent === name)!.click());

it("empties simulators instead of deleting them only when that is chosen, each time", async () => {
  expect(await ask("simulators")).toContain("simulatorsWith its apps and sign-ins");
  await press("Reset");
  expect(document.body.textContent).toContain("simulatorsOnly its apps and sign-ins go");
  expect(document.body.textContent).toContain("Each keeps its name and ID");
  await press("Free 1 GB");
  expect(onConfirm).toHaveBeenLastCalledWith(true, false);
  expect(document.body.textContent).toContain("simulatorsWith its apps and sign-ins");
  await press("Free 1 GB");
  expect(onConfirm).toHaveBeenLastCalledWith(false, false);
});

it("offers no reset without a simulator", async () => {
  expect(await ask("build", "folders")).not.toContain("Reset");
});

it("warns of nothing when it all comes back", async () => {
  const said = await ask("build", "caches");
  expect(said).toContain("Comes back: build files and download caches.");
  expect(said).not.toMatch(/Not needed|Stops working|can't be restored/);
});

it("names what can't be restored, the biggest five first, and counts the rest", async () => {
  const simulators = [1, 2, 3, 4, 5, 6].map((n) => ({ ...ticked("simulators"), id: `simulator/${n}`, name: `iPhone ${n}`, bytes: n * 1e9 }));
  const tree = { ...ticked("worktrees"), id: "worktree/web/fix", name: "web", folder: "fix", bytes: 9e9, note: "Has a .env of its own" };
  await act(async () =>
    root.render(<DiskConfirmDialog open groups={groupRows([...simulators, tree], NO_PICKS)} onCancel={vi.fn()} onConfirm={onConfirm} />),
  );
  const rows = [...document.body.querySelectorAll("li")].map((li) => li.textContent);
  expect(rows[0]).toBe("web · fixHas a .env of its own. Its branch stays9 GB");
  expect(rows[1]).toBe("iPhone 6With its apps and sign-ins6 GB");
  expect(rows).toHaveLength(6);
  expect(rows[5]).toBe("and 2 more3 GB");
});

it("asks whether what was ticked for this once goes automatically, too", async () => {
  const automatic = GROUPS.filter((g) => g.id === "packages");
  const groups = groupRows([ticked("packages")], NO_PICKS);
  await act(async () => root.render(<DiskConfirmDialog open groups={groups} automatic={automatic} onCancel={vi.fn()} onConfirm={onConfirm} />));
  expect(document.body.textContent).toContain("Clean installed packages automatically from now on, too");
  await press("Free 1 GB");
  expect(onConfirm).toHaveBeenLastCalledWith(false, false);
  await act(async () => document.body.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
  await press("Free 1 GB");
  expect(onConfirm).toHaveBeenLastCalledWith(false, true);
});
