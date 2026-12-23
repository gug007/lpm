// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  GitChangedFiles: vi.fn(),
  GitCommitChecked: vi.fn(),
  GitCommitParts: vi.fn(),
  GitDiff: vi.fn(),
  GitFileLineCounts: vi.fn(),
  GitFileParts: vi.fn(),
  GitScanSecrets: vi.fn(),
}));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), loading: vi.fn() }));

vi.mock("../../bridge/commands", () =>
  new Proxy(commands as Record<string, unknown>, {
    has: () => true,
    get: (t, prop: string) => (prop === "then" ? undefined : (t[prop] ?? vi.fn(() => Promise.resolve(null)))),
  }));
vi.mock("../../bridge/runtime", () =>
  new Proxy({}, { has: () => true, get: (_t, prop) => (prop === "then" ? undefined : vi.fn()) }));
vi.mock("../notifications/toast", () => ({ toast }));
vi.mock("../hooks/useAIPicker", () => ({ useAIPicker: () => ({ anyAvailable: false }) }));
vi.mock("../hooks/useAIGeneration", () => ({
  isCanceledError: () => false,
  useAIGeneration: () => ({ generating: false, run: vi.fn(), cancel: vi.fn() }),
}));
vi.mock("./syntaxTokens", () => ({ useRowTokens: () => new Map() }));
vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ index, key: index, start: 0, size: 26 })),
    getTotalSize: () => count * 26,
    measureElement: () => {},
  }),
}));

import { CommitModal } from "./CommitModal";

const FILE = "src/billing.ts";
const diff = (price = "PRICES[plan] ?? PRICES.starter") =>
  `@@ -14,4 +14,5 @@\n a\n-  price = PRICES[plan];\n+  price = ${price};\n b\n+  trial_period_days: 14,\n c\n`;
const file = (stamp: string, text = diff()) => ({ stamp, diff: text, parts: 2, modeChanged: false });

let container: HTMLDivElement;
let root: Root;
const onClose = vi.fn();

const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
  });
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label)!;
const click = async (el: HTMLElement) => {
  await act(async () => el.click());
  await settle();
};
const changeAt = (line: number) =>
  document.querySelector<HTMLInputElement>(`input[aria-label="Commit the change at line ${line}"]`);
const fileTick = (name: string) =>
  document
    .querySelector(`button[aria-label$="the diff of ${name}"]`)!
    .parentElement!.querySelector<HTMLInputElement>("input[type=checkbox]")!;
const openFile = () => click(document.querySelector<HTMLElement>('button[aria-label="Show the diff of billing.ts"]')!);

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  commands.GitChangedFiles.mockResolvedValue([
    { path: FILE, status: "modified", staged: false },
    { path: "src/new.ts", status: "untracked", staged: false },
  ]);
  commands.GitFileLineCounts.mockResolvedValue([
    { path: FILE, added: 2, removed: 1 },
    { path: "src/new.ts", added: 30, removed: 0 },
  ]);
  commands.GitCommitChecked.mockResolvedValue(null);
  commands.GitCommitParts.mockResolvedValue(null);
  commands.GitScanSecrets.mockResolvedValue([]);
  commands.GitDiff.mockResolvedValue(diff());
  commands.GitFileParts.mockResolvedValue(file("1:2"));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<CommitModal open projectName="shop" projectPath="/shop" onClose={onClose} onCommitted={vi.fn()} />);
  });
  await settle();
  const box = document.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, "Fall back to starter");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a file with two changes", () => {
  it("commits the ticked one and leaves the other for later", async () => {
    await openFile();
    await click(changeAt(17)!);

    expect([changeAt(15)!.checked, changeAt(17)!.checked]).toEqual([true, false]);
    expect(fileTick("billing.ts").indeterminate).toBe(true);
    expect(document.body.textContent).toContain("1 of 2 changes goes in. The rest stays uncommitted.");
    expect(document.body.textContent).toContain("2/2+31−1");

    await click(button("Commit"));
    const picked = [{ path: FILE, stamp: "1:2", parts: [0] }];
    expect(commands.GitScanSecrets).toHaveBeenCalledWith("/shop", ["src/new.ts"], picked);
    expect(commands.GitCommitParts.mock.calls).toEqual([
      ["/shop", "Fall back to starter", ["src/new.ts"], picked, null, false],
    ]);
    expect(commands.GitCommitChecked).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("goes in whole when its changes are only looked at, or its own tick takes them all", async () => {
    await openFile();
    await click(changeAt(17)!);
    await click(fileTick("billing.ts"));
    expect(fileTick("billing.ts").indeterminate).toBe(false);
    await click(button("Commit"));
    expect(commands.GitCommitChecked.mock.calls).toEqual([
      ["/shop", "Fall back to starter", [FILE, "src/new.ts"], null, false],
    ]);
    expect(commands.GitCommitParts).not.toHaveBeenCalled();
  });

  it("stays out once none is ticked, and comes back with one", async () => {
    await openFile();
    await click(changeAt(15)!);
    await click(changeAt(17)!);
    expect(fileTick("billing.ts").checked).toBe(false);
    expect(document.body.textContent).toContain("Changes1/2");
    await click(changeAt(17)!);
    await click(button("Commit"));
    expect(commands.GitCommitParts.mock.calls[0][3]).toEqual([{ path: FILE, stamp: "1:2", parts: [1] }]);
  });

  it("shows the file as it is now when it changed before the commit", async () => {
    await openFile();
    await click(changeAt(15)!);
    const refused = `${FILE} changed after you picked its changes. Check it again.`;
    commands.GitCommitParts.mockRejectedValueOnce(refused);
    commands.GitFileParts.mockResolvedValue(file("1:3", diff("PRICES.pro")));
    await click(button("Commit"));
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(`Commit failed: ${refused}`);
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("PRICES.pro");
    expect([changeAt(15)!.checked, changeAt(17)!.checked]).toEqual([false, true]);

    await click(button("Commit"));
    expect(commands.GitCommitParts.mock.calls[1][3]).toEqual([{ path: FILE, stamp: "1:3", parts: [1] }]);
  });

  it("takes a formatter hook's fix along on the next try", async () => {
    await openFile();
    await click(changeAt(17)!);
    commands.GitCommitParts.mockResolvedValueOnce({ hook: "pre-commit", summary: null, output: "", changed: [FILE] });
    commands.GitFileParts.mockResolvedValue(file("1:3", diff("PRICES[plan]")));
    await click(button("Commit"));
    await click(button("Add the file it changed and commit"));
    expect(commands.GitCommitParts.mock.calls[1][3]).toEqual([{ path: FILE, stamp: "1:3", parts: [0] }]);
  });

  it("stops the retry when a hook moved the ticked change", async () => {
    await openFile();
    await click(changeAt(17)!);
    commands.GitCommitParts.mockResolvedValueOnce({ hook: "pre-commit", summary: null, output: "", changed: [FILE] });
    const merged = "@@ -14,4 +14,5 @@\n a\n-  price = PRICES[plan];\n-b\n+  price = 1;\n+  trial_period_days: 14,\n+b\n c\n";
    commands.GitFileParts.mockResolvedValue({ stamp: "1:3", diff: merged, parts: 1, modeChanged: false });
    await click(button("Commit"));
    expect(toast.error).toHaveBeenCalledWith(`${FILE} changed. Check which of its changes are ticked.`);
    expect(button("Try again")).toBeTruthy();
    expect(fileTick("billing.ts").checked).toBe(false);
  });
});

describe("a file that only goes in whole", () => {
  it("shows its diff without ticks where lpm is too old to split it", async () => {
    commands.GitFileParts.mockRejectedValue("command git_file_parts not found");
    await openFile();
    expect(changeAt(15)).toBeNull();
    expect(document.body.textContent).toContain("trial_period_days");
  });

  it("asks nothing about a new file", async () => {
    await click(document.querySelector<HTMLElement>('button[aria-label="Show the diff of new.ts"]')!);
    expect(commands.GitFileParts).not.toHaveBeenCalled();
    expect(commands.GitDiff).toHaveBeenCalledWith("/shop", ["src/new.ts"]);
  });
});
