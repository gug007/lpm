// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loss = vi.hoisted(() => vi.fn());
vi.mock("../../bridge/commands", () => ({ BranchLoss: loss }));

import { BranchLossNote } from "./BranchLossNote";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => act(() => root.unmount()));

const show = async (answer: Promise<object>) => {
  loss.mockReturnValue(answer);
  await act(async () => root.render(<BranchLossNote projectPath="/code/web" branch="feat" />));
  return container.textContent;
};
const DAY_AGO = Math.floor(Date.now() / 1000) - 86_400;

describe("what deleting a branch would lose", () => {
  it("says it is looking until it knows", async () => {
    expect(await show(new Promise(() => {}))).toBe("Checking for commits that are only here…");
  });

  it("counts the commits that are nowhere else, with the newest", async () => {
    const found = { count: 3, newestSubject: "Expire invites after 7 days", newestDate: DAY_AGO, alsoOn: "" };
    expect(await show(Promise.resolve(found))).toBe(
      "3 commits are only on this branch and would be lost.Newest: Expire invites after 7 days, 1d ago",
    );
  });

  it("says where everything on it also is, with no warning", async () => {
    const found = { count: 0, newestSubject: "", newestDate: 0, alsoOn: "main" };
    expect(await show(Promise.resolve(found))).toBe("Everything on it is already in main");
    expect(container.innerHTML).not.toContain("accent-red");
  });

  it("keeps the general warning when it can't tell", async () => {
    expect(await show(Promise.reject(new Error("no such command")))).toBe(
      "This removes it even if it has unmerged commits.",
    );
  });
});
