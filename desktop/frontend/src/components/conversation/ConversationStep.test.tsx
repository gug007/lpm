// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ToolItem } from "../../conversation/types";
import { noteAskedStep, useAskedStep } from "../../store/askedStep";
import { ConversationStep } from "./ConversationStep";
import {
  ConversationScopeContext,
  type ConversationScope,
  type ConversationState,
} from "./conversationScope";
import { ConversationStateProvider } from "./ConversationStateProvider";

const openUrl = vi.fn();
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: () => () => {},
  BrowserOpenURL: (url: string) => openUrl(url),
}));
const detail = vi.fn();
const copied = vi.fn(async (_text: string) => {});
vi.mock("../../../bridge/commands", () => ({
  AgentConversationDetail: (...args: unknown[]) => detail(...args),
  SetClipboardText: (text: string) => copied(text),
}));
const { failed } = vi.hoisted(() => ({ failed: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: { error: failed } }));

let container: HTMLDivElement;
let root: Root;
const showTerminal = vi.fn();
const openDiff = vi.fn();
const scope = {
  showTerminal,
  openFile: vi.fn(),
  openDiff,
  relative: (path: string) => path,
  projectName: "app",
  terminalId: "term",
  session: { provider: "claude", sessionId: "s" },
} as unknown as ConversationScope;
const NOW = 1_800_000_000_000;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ now: NOW });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  showTerminal.mockClear();
  useAskedStep.setState({ asked: {}, answeredAt: {} });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function show(item: ToolItem, live: boolean, preview?: string) {
  const state: ConversationState = { live, revealed: false, stopped: new Map(), preview };
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationStateProvider value={state}>
          <ConversationStep item={item} />
        </ConversationStateProvider>
      </ConversationScopeContext.Provider>,
    ),
  );
}

const command: ToolItem = {
  id: "t",
  kind: "tool",
  what: "run",
  verb: "Running",
  subject: "npm test",
  code: true,
  state: "running",
  at: NOW - 168_000,
  tail: ["✓ auth.test.ts (12 tests)", "❯ deploy.test.ts running 3 of 9…"],
};

async function copyCommand(item: ToolItem) {
  copied.mockClear();
  failed.mockClear();
  show(item, false);
  act(() => void container.querySelector("button")!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true })));
  const choice = [...document.querySelectorAll<HTMLElement>("button, [role=menuitem]")].find((el) => el.textContent === "Copy command")!;
  await act(async () => choice.click());
}

describe("ConversationStep", () => {
  it("copies the command itself, whole, where the line says what it's for", async () => {
    const item: ToolItem = { ...command, state: "done", subject: "Run the tests", code: false };
    const whole = "cd app && npm test -- --run\necho done";
    detail.mockResolvedValue({ ok: true, parts: [{ label: "Command", text: whole }, { label: "Output", text: "ok" }] });
    await copyCommand(item);
    expect(detail).toHaveBeenLastCalledWith("app", "claude", "s", "t", undefined, true);
    expect(copied).toHaveBeenCalledWith(whole);
  });

  it("says when it couldn't read the command, rather than copy what it's for", async () => {
    detail.mockRejectedValue(new Error("gone"));
    await copyCommand({ ...command, state: "done", subject: "Run the tests", code: false });
    expect(copied).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledOnce();
    detail.mockReset();
  });

  it("shows a running command's time and the last lines it printed", () => {
    show(command, true);
    expect(container.textContent).toContain("2m 48s");
    expect(container.textContent).toContain("❯ deploy.test.ts running 3 of 9…");
    act(() => vi.advanceTimersByTime(2000));
    expect(container.textContent).toContain("2m 50s");
    expect(container.textContent).not.toContain("Open in terminal");
  });

  it("waits for approval while the card asks about it, then counts from nothing", () => {
    act(() => noteAskedStep("term", "t"));
    show(command, true);
    expect(container.textContent).toBe("Waiting for approvalnpm test");
    expect(container.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe("Waiting for approval");
    show({ ...command, id: "other" }, true);
    expect(container.textContent).toContain("Runningnpm test· 2m 48s");
    show(command, true);
    act(() => noteAskedStep("term", undefined));
    expect(container.textContent).toContain("Runningnpm test· 0s");
    act(() => vi.advanceTimersByTime(3000));
    expect(container.textContent).toContain("· 3s");
  });

  it("keeps how long a command ran, and counts one that waited from when it began", () => {
    show({ ...command, verb: "Ran", state: "done", tail: undefined, note: "48 passed", took: 846 }, false);
    expect(container.textContent).toBe("Rannpm test· 48 passed14m 6s");
    show({ ...command, began: NOW - 4000 }, true);
    expect(container.textContent).toContain("Runningnpm test· 4s");
  });

  it("keeps an edit to its line while the card shows its change to approve", async () => {
    detail.mockResolvedValue({ ok: true, item: "w", parts: [{ label: "", style: "diff", text: "@@ -1 +1 @@\n+new line" }] });
    const editing: ToolItem = { id: "w", kind: "tool", what: "edit", verb: "Editing", subject: "a.ts", path: "/p/a.ts", state: "running" };
    act(() => noteAskedStep("term", "w"));
    show(editing, true, "w");
    await act(async () => {});
    expect(container.textContent).toBe("Waiting for approvala.ts");
    act(() => noteAskedStep("term", undefined));
    await act(async () => {});
    expect(container.textContent).toContain("new line");
  });

  it("shows the first lines of the edit the live turn previews", async () => {
    const diff = ["@@ -1,8 +1,8 @@", ...Array.from({ length: 8 }, (_, i) => `+line ${i + 1}`)].join("\n");
    detail.mockResolvedValue({ ok: true, item: "e", parts: [{ label: "File", style: "code", text: "a.ts" }, { label: "", style: "diff", text: diff }] });
    const edited: ToolItem = { id: "e", kind: "tool", what: "edit", verb: "Edited", subject: "a.ts", path: "/p/a.ts", state: "done", added: 8, removed: 0 };
    show(edited, true, "e");
    await act(async () => {});
    expect(container.textContent).toContain("line 5");
    expect(container.textContent).not.toContain("line 8");
    expect(container.textContent).toContain("Show all 9 lines");
    const open = [...container.querySelectorAll("button")].find((b) => b.textContent === "Open diff");
    act(() => open?.click());
    expect(openDiff).toHaveBeenCalledWith("/p/a.ts");
    show({ ...edited, id: "other" }, true, "e");
    await act(async () => {});
    expect(container.textContent).not.toContain("line 1");
  });

  it("shows the command under a running row that says what it's for, as the terminal does", () => {
    const counting = { ...command, subject: "Count characters in X draft posts", code: false, tail: [] };
    show({ ...counting, command: "python3 count_chars.py x-drafts.md" }, true);
    expect(container.textContent).toContain("⎿ $ python3 count_chars.py x-drafts.md");
    show(counting, true);
    expect(container.textContent).not.toContain("⎿");
  });

  it("keeps a failed command to its line, saying why, until it's clicked", async () => {
    detail.mockResolvedValue({ ok: true, item: "t", parts: [{ label: "Error", style: "code", text: "Exit code 1\nboom" }] });
    show({ ...command, verb: "Ran", state: "failed", tail: undefined, note: "exit 1 · boom" }, false);
    await act(async () => {});
    const row = container.querySelector("button[aria-expanded]");
    expect(row?.getAttribute("aria-expanded")).toBe("false");
    expect(row?.textContent).toContain("· exit 1 · boom");
    expect(container.textContent).not.toContain("Exit code 1");
    act(() => (row as HTMLButtonElement).click());
    await act(async () => {});
    expect(row?.getAttribute("aria-expanded")).toBe("true");
    expect(container.textContent).toContain("Exit code 1");
  });

  it("goes back to one line once the command is over, or the turn is", () => {
    show({ ...command, verb: "Ran", state: "done", tail: undefined, note: "9 passed" }, true);
    expect(container.textContent).not.toContain("deploy.test.ts running");
    expect(container.textContent).toContain("9 passed");
    show(command, false);
    expect(container.textContent).not.toContain("deploy.test.ts running");
    expect(container.textContent).not.toContain("2m 48s");
  });

  it("tells each state by its mark's name as well as its colour", () => {
    const mark = () => container.querySelector('[role="img"]')?.getAttribute("aria-label");
    show(command, true);
    expect(mark()).toBe("Running");
    show({ ...command, past: "Ran" }, false);
    expect(mark()).toBe("Stopped");
    expect(container.querySelector("button")?.textContent).toMatch(/^Ran\s*npm test\s*· stopped$/);
    show({ ...command, verb: "Ran", state: "failed", note: "2 failing" }, true);
    expect(mark()).toBe("Failed");
    show({ ...command, verb: "Ran", state: "failed", note: "2 failing", retried: true }, true);
    expect(mark()).toBe("Retried");
    expect(container.innerHTML).not.toContain("accent-red");
  });

  it("opens the artifact a publish made from the end of its line", () => {
    const url = "https://claude.ai/artifact/N7KUPNcPs33FA5jDbbwD5M";
    show({ id: "a", kind: "tool", what: "other", verb: "Updated artifact", subject: "Q3 plan", state: "done", link: url }, true);
    const open = container.querySelector<HTMLAnchorElement>('a[aria-label="Open Q3 plan"]');
    expect(open?.getAttribute("href")).toBe(url);
    expect(container.querySelector("button[aria-expanded]")?.contains(open!)).toBe(false);
    act(() => open?.click());
    expect(openUrl).toHaveBeenCalledWith(url);
    expect(container.querySelector("button[aria-expanded]")?.getAttribute("aria-expanded")).toBe("false");
    show({ id: "b", kind: "tool", what: "other", verb: "Used", subject: "read_file", state: "done" }, true);
    expect(container.querySelector("a")).toBeNull();
  });

  it("says the folder of an edit whose turn edited another file of its name", () => {
    const edit = {
      kind: "tool", id: "e", what: "edit", verb: "Edited", subject: "page.tsx", path: "app/blog/page.tsx",
      added: 1, removed: 0, state: "done",
    } as unknown as ToolItem;
    show(edit, false);
    expect(container.textContent).not.toContain("app/blog/");
    show({ ...edit, sharesName: true }, false);
    expect(container.textContent).toContain("app/blog/");
  });
});
