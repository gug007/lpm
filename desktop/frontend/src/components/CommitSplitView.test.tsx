// @vitest-environment happy-dom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const diff = "@@ -1,3 +1,4 @@\n a\n-old\n+new\n b\n+trial\n c";
const git = vi.hoisted(() => ({ GitDiff: vi.fn(), GitFileParts: vi.fn(), GitChangedFiles: vi.fn(), GitStatus: vi.fn() }));
vi.mock("../../bridge/commands", () => git);
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../store/app", () => ({ useAppStore: (pick: (s: unknown) => unknown) => pick({ projects: [] }) }));
vi.mock("../notifications/toast", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("./CommitSplitHookPanel", () => ({ CommitSplitHookPanel: () => null }));

import { readFileChanges, type FilePick } from "../commitParts";
import { moveFile, type CommitGroup } from "../commitSplit";
import { useCommitFiles } from "../hooks/useCommitFiles";
import type { CommitSplit } from "../hooks/useCommitSplit";
import { CommitSplitView } from "./CommitSplitView";

const FILES = [
  { path: "src/a.ts", status: "modified", staged: false },
  { path: "src/b.ts", status: "untracked", staged: false },
];
const commitAll = vi.fn(async () => true);
let picks: Map<string, FilePick>;
let container: HTMLDivElement;
let root: Root;

function Harness() {
  const [groups, setGroups] = useState<CommitGroup[] | null>([
    { message: "One", files: ["src/a.ts"] },
    { message: "Two", files: ["src/b.ts"] },
  ]);
  const changes = useCommitFiles("/p");
  const split = {
    groups,
    landed: 0,
    busy: false,
    picks,
    hook: { stopped: null },
    setGroups,
    move: (file: string, to: number) => setGroups(moveFile(groups!, file, to)),
    commitAll,
  } as unknown as CommitSplit;
  return (
    <>
      <button onClick={() => changes.fill(FILES as never)}>fill</button>
      <CommitSplitView
        split={split}
        projectName="p"
        projectPath="/p"
        changes={changes}
        lineCounts={new Map([["src/a.ts", { path: "src/a.ts", added: 2, removed: 1 }], ["src/b.ts", { path: "src/b.ts", added: 9, removed: 0 }]])}
        onBack={() => {}}
        onClose={() => {}}
        onDone={() => {}}
        onStopped={() => {}}
      />
    </>
  );
}

const button = (name: string) =>
  [...container.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === name || b.textContent === name)!;
const rows = () => [...container.querySelectorAll("li")].map((li) => li.textContent);
const click = (el: Element) => act(async () => (el as HTMLElement).click());

async function show() {
  await act(async () => root.render(<Harness />));
  await click(button("fill"));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  commitAll.mockClear();
  picks = new Map();
  git.GitStatus.mockResolvedValue(null);
  git.GitDiff.mockResolvedValue(diff);
  git.GitFileParts.mockResolvedValue({ stamp: "1", diff, parts: 2, modeChanged: false });
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("shows each file's status and line counts", async () => {
  await show();
  expect(rows()[0]).toMatch(/^Msrc\/a\.ts\+2−1/);
  expect(rows()[1]).toMatch(/^Usrc\/b\.ts\+9/);
});

it("opens a file's diff in place, from its name or arrow, and keeps it open when the file moves", async () => {
  await show();
  await click(container.querySelector('span[title="src/a.ts"]')!);
  expect(rows()[0]).toContain("trial");
  await act(async () => {
    const select = container.querySelector<HTMLSelectElement>('select[aria-label="Commit for src/a.ts"]')!;
    select.value = "1";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(rows().find((row) => row?.includes("src/a.ts"))).toContain("trial");
  await click(button("Hide the diff of src/a.ts"));
  expect(container.textContent).not.toContain("trial");
});

it("counts and shows only the ticked changes of a file that goes in with some", async () => {
  const { changes } = readFileChanges({ stamp: "1", diff, parts: 2, modeChanged: false })!;
  picks = new Map([["src/a.ts", { path: "src/a.ts", stamp: "1", ticked: new Set([1]), changes }]]);
  await show();
  expect(rows()[0]).toMatch(/only its ticked changes\+1/);
  await click(button("Show the diff of src/a.ts"));
  expect(rows()[0]).toContain("trial");
  expect(rows()[0]).toContain("old");
  expect(rows()[0]).not.toContain("new");
});

it("commits from a message, and pushes too with Shift", async () => {
  await show();
  const press = (shiftKey: boolean) =>
    act(async () => {
      container
        .querySelector("textarea")!
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", metaKey: true, shiftKey, bubbles: true }));
    });
  await press(false);
  await press(true);
  expect(commitAll.mock.calls).toEqual([[false, false], [true, false]]);
});
