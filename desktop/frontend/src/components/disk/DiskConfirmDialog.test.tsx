// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DiskGroupId } from "../../diskGroups";
import { groupRows, type DiskItem } from "../../diskItems";
import { NO_PICKS } from "../../diskPicks";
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
  expect(said).toContain("Can't be restored: everything in the folders you added.");
});

const press = (name: string) =>
  act(async () => [...document.body.querySelectorAll("button")].find((b) => b.textContent === name)!.click());

it("empties simulators instead of deleting them only when that is chosen, each time", async () => {
  expect(await ask("simulators")).toContain("Can't be restored: the simulators, with their apps and sign-ins.");
  await press("Reset");
  expect(document.body.textContent).toContain("Can't be restored: the apps and sign-ins in the simulators.");
  expect(document.body.textContent).toContain("Each keeps its name and ID");
  await press("Free 1 GB");
  expect(onConfirm).toHaveBeenLastCalledWith(true);
  expect(document.body.textContent).toContain("Can't be restored: the simulators, with");
  await press("Free 1 GB");
  expect(onConfirm).toHaveBeenLastCalledWith(false);
});

it("offers no reset without a simulator", async () => {
  expect(await ask("build", "folders")).not.toContain("Reset");
});

it("warns of nothing when it all comes back", async () => {
  const said = await ask("build", "caches");
  expect(said).toContain("Comes back: build files and download caches.");
  expect(said).not.toMatch(/Not needed|Stops working|Can't be restored/);
});
