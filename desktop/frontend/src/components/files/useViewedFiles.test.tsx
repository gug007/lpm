// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FileMark } from "../../fileTicks";
import type { ReviewMode } from "../review/reviewSource";
import type { ChangedFile } from "./useChangedFiles";

const git = vi.hoisted(() => ({
  // What each review compares, by its `head` ("" for the working copy).
  marks: {} as Record<string, Record<string, FileMark>>,
  asked: [] as string[][],
  changed: (_files: string[] | null) => {},
}));
const errors = vi.hoisted(() => vi.fn());

vi.mock("../../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: errors }) }));
vi.mock("../../../bridge/commands", () => ({
  GitFileMarks: vi.fn(async (_root: string, files: ChangedFile[], _mode: string, _base: string, head?: string) => {
    git.asked.push(files.map((f) => f.path));
    const known = git.marks[head ?? ""];
    if (!known) throw new Error("git stopped");
    return Object.fromEntries(files.map((f) => [f.path, known[f.path]]));
  }),
}));
vi.mock("../../hooks/useGitChanged", () => ({
  useGitChanged: (_root: string, onChanged: (files: string[] | null) => void, active = true) => {
    if (active) git.changed = onChanged;
  },
}));

import { useFileTicksStore } from "../../store/fileTicks";
import { useViewedFiles, type ViewedFiles } from "./useViewedFiles";

const FILES: ChangedFile[] = [
  { path: "a.ts", status: "modified" },
  { path: "b.ts", status: "modified" },
];

let container: HTMLDivElement;
let root: Root;
let ticks: ViewedFiles;

interface HarnessProps {
  mode?: ReviewMode;
  base?: string;
  head?: string;
  files?: ChangedFile[];
  active?: boolean;
}

function Harness({ mode, base, head, files = FILES, active = true }: HarnessProps) {
  ticks = useViewedFiles("/p", files, active, mode, base, head);
  return null;
}

const run = (fn: () => unknown) =>
  act(async () => {
    await fn();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
const show = (props: Parameters<typeof Harness>[0] = {}) => run(() => root.render(<Harness {...props} />));

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  useFileTicksStore.setState({ roots: {} });
  errors.mockClear();
  git.asked = [];
  git.marks = { "": { "a.ts": { from: "head", to: "a1" }, "b.ts": { from: "head", to: "b1" } } };
  container = document.createElement("div");
  root = createRoot(container);
  await show();
});

afterEach(() => run(() => root.unmount()));

it("reads nothing until a file is ticked, then says when it changes", async () => {
  expect(git.asked).toEqual([]);
  await run(() => ticks.toggle("a.ts"));
  expect([...ticks.viewed]).toEqual(["a.ts"]);

  git.marks[""]["a.ts"] = { from: "head", to: "a2" };
  const before = git.asked.length;
  await run(() => git.changed(["b.ts"]));
  expect(git.asked).toHaveLength(before);
  await run(() => git.changed(["a.ts"]));
  expect(ticks.viewed.size).toBe(0);
  expect([...ticks.changed]).toEqual(["a.ts"]);
});

it("reads a ticked file alone, and all of them as the review comes back on screen", async () => {
  await run(() => ticks.toggle("a.ts"));
  git.asked = [];
  await run(() => ticks.toggle("b.ts"));
  expect(git.asked.flat()).not.toContain("a.ts");
  expect([...ticks.viewed].sort()).toEqual(["a.ts", "b.ts"]);

  await show({ active: false });
  git.asked = [];
  await show();
  expect(git.asked).toEqual([["a.ts", "b.ts"]]);
});

it("reads a file again that left the changes and came back as something else", async () => {
  await run(() => ticks.toggle("a.ts"));
  await show({ files: [FILES[1]] });
  git.marks[""]["a.ts"] = { from: "head", to: "a2" };
  await run(() => git.changed(["a.ts"]));
  await show();
  expect([...ticks.changed]).toEqual(["a.ts"]);
});

it("has a file viewed as a whole once its last turn is read too", async () => {
  await run(() => ticks.toggle("a.ts"));
  git.marks[""]["a.ts"] = { from: "head", to: "a2" };
  git.marks.end = { "a.ts": { from: "a1", to: "a2" } };
  await show({ mode: "base", base: "start", head: "end" });
  expect(ticks.viewed.size).toBe(0);
  await run(() => ticks.toggle("a.ts"));
  expect([...ticks.viewed]).toEqual(["a.ts"]);
  await show();
  expect([...ticks.viewed]).toEqual(["a.ts"]);
});

it("keeps a file viewed while the rest of a turn still going is read again", async () => {
  git.marks.one = { "a.ts": { from: "a0", to: "a1" } };
  git.marks.two = { "a.ts": { from: "a0", to: "a1" } };
  await show({ mode: "base", base: "start", head: "one" });
  await run(() => ticks.toggle("a.ts"));
  act(() => root.render(<Harness mode="base" base="start" head="two" />));
  expect([...ticks.viewed]).toEqual(["a.ts"]);
  await run(() => {});
  expect([...ticks.viewed]).toEqual(["a.ts"]);
});

it("keeps ticks over a restart, and says why one didn't go through", async () => {
  await run(() => ticks.toggle("b.ts"));
  expect(JSON.parse(localStorage.getItem("lpm-files-viewed") ?? "{}")["/p"].files).toEqual({ "b.ts": [["head", "b1"]] });
  git.marks = {};
  await run(() => ticks.toggle("a.ts"));
  expect(errors).toHaveBeenCalledWith("Couldn't tick the file off", { description: "Error: git stopped" });
  expect([...ticks.viewed]).toEqual(["b.ts"]);
});
