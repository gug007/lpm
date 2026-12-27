// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ push: vi.fn(), sync: vi.fn() }));
vi.mock("../gitPushErrors", () => ({ pushBranch: mocks.push, pullAndPush: mocks.sync }));
vi.mock("../store/app", () => ({ useAppStore: { getState: () => ({ projects: [] }) } }));

import { PrUnpushedLine } from "./PrUnpushedLine";

let container: HTMLDivElement;
let root: Root;
const button = () => container.querySelector("button")!;
const show = (ahead: number, behind: number) =>
  act(() =>
    root.render(<PrUnpushedLine projectName="shop" projectPath="/shop" branch="feat/x" ahead={ahead} behind={behind} />),
  );

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.push.mockReset().mockResolvedValue(undefined);
  mocks.sync.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("names what the merge leaves out and pushes it, once", async () => {
  let done = () => {};
  mocks.push.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
  show(2, 0);
  expect(container.textContent).toBe("2 commits not pushed yet won't be mergedPush");
  act(() => button().click());
  expect(button().disabled).toBe(true);
  expect(mocks.push).toHaveBeenCalledWith("/shop", "shop", "feat/x", 2);
  await act(async () => done());
  expect(button().disabled).toBe(false);
});

it("pulls first when origin has commits of its own", async () => {
  show(1, 3);
  expect(container.textContent).toBe("1 commit not pushed yet won't be mergedSync");
  await act(async () => button().click());
  expect(mocks.sync).toHaveBeenCalledWith("/shop", "feat/x");
  expect(mocks.push).not.toHaveBeenCalled();
});
