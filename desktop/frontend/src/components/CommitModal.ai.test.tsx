// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const commands = vi.hoisted(() => ({
  GenerateCommitMessage: vi.fn(),
  GenerateCommitSplit: vi.fn(),
  GitChangedFiles: vi.fn(),
  GitCommitChecked: vi.fn(),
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
vi.mock("../hooks/useAIPicker", () => {
  const ai = { anyAvailable: true, aiCLIs: { claude: true }, selectedCLI: "claude", cliLabel: "Claude" };
  const pick = { cli: "claude", model: "", effort: "", fast: false, account: null };
  return { useAIPicker: () => ai, aiRunPick: () => pick };
});
vi.mock("./ui/AIPickerButton", () => ({
  AIPickerButton: ({ onGenerate }: { onGenerate: () => void }) => <button onClick={onGenerate}>Generate with AI</button>,
}));
vi.mock("./InstructionsChip", () => ({ InstructionsChip: () => null }));
vi.mock("./ChangedFilesTree", () => ({
  ChangedFilesTree: ({ selected }: { selected: Set<string> }) => <div data-tree>{[...selected].sort().join(",")}</div>,
  TriStateCheckbox: () => null,
  checkState: () => "all",
}));

import { commitDraft } from "../store/commitDrafts";
import { CommitModal } from "./CommitModal";

let container: HTMLDivElement;
let root: Root;

const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
  });
const button = (label: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
const click = async (label: string) => {
  await act(async () => button(label)!.click());
  await settle();
};
const box = () => document.querySelector("textarea")!;
const type = (text: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), text);
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
const tree = () => document.querySelector("[data-tree]")?.textContent;
const render = async (props: { checkSecrets?: boolean } = {}) => {
  await act(async () => {
    root.render(<CommitModal open projectName="shop" projectPath="/shop" onClose={vi.fn()} onCommitted={vi.fn()} {...props} />);
  });
  await settle();
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  localStorage.clear();
  commands.GitChangedFiles.mockResolvedValue([
    { path: ".env.local", status: "untracked", staged: false },
    { path: "src/a.ts", status: "modified", staged: false },
  ]);
  commands.GitCommitChecked.mockResolvedValue(null);
  commands.GitScanSecrets.mockResolvedValue([]);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("a message the AI wrote over", () => {
  it("comes back with its draft, whatever number of times the AI tried", async () => {
    commands.GenerateCommitMessage.mockResolvedValueOnce("feat: first").mockResolvedValueOnce("feat: second");
    await render();
    await type("Fix #214");
    await click("Generate with AI");
    await click("Generate with AI");
    expect(box().value).toBe("feat: second");
    expect(document.body.textContent).toContain("AI replaced the message you typed");

    await click("Put mine back");
    expect(box().value).toBe("Fix #214");
    expect(commitDraft("/shop")?.message).toBe("Fix #214");
    expect(button("Put mine back")).toBeUndefined();
  });

  it("is let go once the new one is edited, and never offered when there was none", async () => {
    commands.GenerateCommitMessage.mockResolvedValue("feat: plans");
    await render();
    await click("Generate with AI");
    expect(button("Put mine back")).toBeUndefined();

    await type("Mine");
    await click("Generate with AI");
    expect(button("Put mine back")).toBeDefined();
    await type("feat: plans, edited");
    expect(button("Put mine back")).toBeUndefined();
  });
});

describe("Back from a split", () => {
  it("draws the file list afresh, with what is left to commit", async () => {
    commands.GenerateCommitSplit.mockResolvedValue([
      { message: "feat: a", files: ["src/a.ts"] },
      { message: "chore: env", files: [".env.local"] },
    ]);
    await render();
    await act(async () => (button("Commit")!.nextElementSibling as HTMLButtonElement).click());
    await click("Split into Commits…");
    expect(button("Make 2 commits")).toBeDefined();
    expect(tree()).toBeUndefined();

    commands.GitCommitChecked.mockResolvedValueOnce(null).mockRejectedValueOnce("nothing to commit");
    commands.GitChangedFiles.mockResolvedValue([{ path: ".env.local", status: "untracked", staged: false }]);
    await click("Make 2 commits");
    expect(document.body.textContent).toContain("1 commit made, 1 to go in this order.");
    expect(button("Make 1 commit")).toBeDefined();

    await click("Back");
    expect(tree()).toBe(".env.local");
  });
});

describe("opened on what Auto Commit found", () => {
  const env = { path: ".env.local", line: 0, rule: "Environment file", masked: "" };

  it("shows it with no commit waiting, and asks again when one is made", async () => {
    commands.GitScanSecrets.mockResolvedValue([env]);
    await render({ checkSecrets: true });
    expect(document.querySelector('[aria-label="Open .env.local"]')).not.toBeNull();
    expect(button("Commit anyway")).toBeUndefined();

    await type("Add env");
    await click("Commit");
    expect(commands.GitCommitChecked).not.toHaveBeenCalled();
    await click("Commit anyway");
    expect(commands.GitCommitChecked).toHaveBeenCalledTimes(1);
  });

  it("lets the commit through once the file is left out", async () => {
    commands.GitScanSecrets.mockResolvedValue([env]);
    await render({ checkSecrets: true });
    await click("Leave file out");
    expect(tree()).toBe("src/a.ts");
    commands.GitScanSecrets.mockResolvedValue([]);
    await type("Change a");
    await click("Commit");
    expect(commands.GitCommitChecked).toHaveBeenCalledWith("/shop", "Change a", ["src/a.ts"], null, false);
  });
});
