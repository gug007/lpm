// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { UnsavedWork } from "../unsavedWork";
import type { ProjectInfo } from "../types";

const work = vi.hoisted(() => ({ byRoot: {} as Record<string, unknown> }));
vi.mock("../unsavedWork", async (original) => ({
  ...(await original<object>()),
  loadUnsavedWork: async (root: string) => work.byRoot[root] ?? null,
}));

vi.mock("../store/app", () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ projects: [] }) }));

import { RemoveWithCopiesBody } from "./RemoveWithCopiesBody";
import { TrashProjectBody } from "./TrashProjectBody";

const project = (name: string, extra: Partial<ProjectInfo> = {}) =>
  ({ name, label: name, root: `/code/${name}`, ...extra }) as ProjectInfo;
const SHOP = project("shop");
const FIX = project("shop-fix", { parentName: "shop" });
const NEXT = project("shop-next", { parentName: "shop", worktree: true, worktreeBranch: "lpm/next" });
const CLEAN = { changed: 0, untracked: 0, unpushed: 0 } as UnsavedWork;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  work.byRoot = {
    "/code/shop-fix": { ...CLEAN, changed: 2, untracked: 1, unpushed: 2 },
    "/code/shop-next": CLEAN,
  };
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function show(body: ReactNode) {
  await act(async () => root.render(body));
  return [...container.querySelectorAll("li")].map((row) => row.textContent);
}

it("says what each duplicate would lose before its original is deleted", async () => {
  const [fix, next] = await show(<RemoveWithCopiesBody project={SHOP} copies={[FIX, NEXT]} />);
  expect(fix).toContain("3 uncommitted files");
  expect(fix).toContain("2 unpushed commits");
  expect(next).toContain("and branch lpm/next");
  expect(next).toContain("clean");
  expect(container.textContent).toContain("The original's source folder stays on disk.");
});

it("says it too when the original goes to the trash", async () => {
  const [fix] = await show(<TrashProjectBody project={SHOP} copies={[FIX]} />);
  expect(fix).toContain("3 uncommitted files");
  expect(container.textContent).toContain("Its duplicate is deleted for good:");
});

it("lists nothing for a project without duplicates", async () => {
  expect(await show(<TrashProjectBody project={SHOP} copies={[]} />)).toEqual([]);
  expect(container.textContent).not.toContain("duplicate");
});
