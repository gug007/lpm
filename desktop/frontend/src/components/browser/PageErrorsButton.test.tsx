// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PageError, PageErrorList } from "./pageErrors";

const h = vi.hoisted(() => ({
  list: { errors: [], more: 0 } as PageErrorList,
  asked: 0,
  cleared: [] as string[],
  listeners: new Set<(p: { id: string; count: number }) => void>(),
  startFix: vi.fn(),
  added: vi.fn(),
}));

vi.mock("../../../bridge/commands", () => ({
  PageErrors: async () => {
    h.asked += 1;
    return structuredClone(h.list);
  },
  ClearPageErrors: async (id: string) => void h.cleared.push(id),
}));
vi.mock("../../../bridge/runtime", () => ({
  EventsOn: (_name: string, fn: (p: { id: string; count: number }) => void) => {
    h.listeners.add(fn);
    return () => h.listeners.delete(fn);
  },
}));
vi.mock("../../ciFix", () => ({ startFix: h.startFix }));
vi.mock("../FixWithAgentItems", () => ({
  FixWithAgentItems: ({ onFix, description, note }: { onFix: (o: unknown) => void; description: string; note?: string }) => (
    <button data-fix data-note={note} title={description} onClick={() => onFix({ id: "claude" })}>
      Fix with Claude
    </button>
  ),
}));

vi.mock("./addToAgentInput", () => ({ addToAgentInput: h.added }));

import { useBrowserUrls } from "../../store/browserUrls";
import { useComposerStore } from "../../store/composer";
import { usePageErrorCounts } from "../../store/pageErrors";
import { useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";
import { PageErrorsButton } from "./PageErrorsButton";

const error = (key: number, over: Partial<PageError> = {}): PageError => ({
  key,
  kind: "error",
  message: `Error ${key}`,
  file: "http://localhost:5173/src/App.tsx",
  line: 10 + key,
  column: 1,
  stack: "",
  count: 1,
  ...over,
});

let container: HTMLDivElement;
let root: Root;

const badge = () => container.querySelector<HTMLButtonElement>("button[aria-haspopup]");
const rows = () => [...container.querySelectorAll<HTMLButtonElement>("button[aria-expanded]:not([aria-haspopup])")];
const fix = () => container.querySelector<HTMLButtonElement>("[data-fix]")!;
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));
const reported = async (list: PageErrorList, id = "browser-1") => {
  h.list = list;
  act(() => h.listeners.forEach((fn) => fn({ id, count: list.errors.length })));
  await settle();
};
const openList = async () => {
  act(() => badge()!.click());
  await settle();
};

beforeEach(async () => {
  h.list = { errors: [], more: 0 };
  h.asked = 0;
  h.cleared.length = 0;
  h.startFix.mockClear();
  h.added.mockClear();
  useTerminalTargets.setState({ byProject: {} });
  useComposerStore.setState({ recent: {} });
  usePageErrorCounts.setState({ counts: {} });
  useBrowserUrls.setState({ urls: { "browser-1": "http://localhost:5173/cart" } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const mount = async () => {
  act(() => root.render(<PageErrorsButton id="browser-1" projectName="shop" />));
  await settle();
};

describe("PageErrorsButton", () => {
  it("is there only while the page has errors", async () => {
    await mount();
    expect(badge()).toBeNull();
    await reported({ errors: [error(0)], more: 0 }, "browser-2");
    expect(badge()).toBeNull();
    await reported({ errors: [error(0), error(1)], more: 0 });
    expect(badge()!.textContent).toBe("2");
    await openList();
    expect(rows()).toHaveLength(2);
    await reported({ errors: [], more: 0 });
    expect(container.textContent).toBe("");
  });

  it("finds the errors a page already had", async () => {
    h.list = { errors: [error(0)], more: 0 };
    await mount();
    expect(badge()!.textContent).toBe("1");
  });

  it("reads the list only while it's open", async () => {
    await mount();
    const before = h.asked;
    await reported({ errors: [error(0)], more: 0 });
    await reported({ errors: [error(0, { count: 9 })], more: 0 });
    expect(h.asked).toBe(before);
    await openList();
    expect(container.textContent).toContain("×9");
    await reported({ errors: [error(0, { count: 12 })], more: 3000 });
    expect(container.textContent).toContain("×12");
    expect(container.textContent).toContain(`and ${(3000).toLocaleString()} more not listed`);
  });

  it("sends nothing until an agent is picked, then all that's listed", async () => {
    await mount();
    await reported({ errors: [error(0), error(1)], more: 0 });
    await openList();
    expect(h.startFix).not.toHaveBeenCalled();
    act(() => fix().click());
    expect(h.startFix).toHaveBeenCalledTimes(1);
    const [project, option, prompt] = h.startFix.mock.calls[0];
    expect([project, option]).toEqual(["shop", { id: "claude" }]);
    expect(prompt).toContain("Page: http://localhost:5173/cart");
    expect(prompt).toContain("Error 0\nat http://localhost:5173/src/App.tsx:10:1");
    expect(prompt).toContain("Error 1\nat http://localhost:5173/src/App.tsx:11:1");
    expect(rows()).toHaveLength(0);
  });

  it("lists and sends the crash ahead of the warnings that came before it", async () => {
    await mount();
    const warnings = [0, 1, 2, 3, 4].map((key) => error(key, { kind: "console", message: `Warning ${key}` }));
    await reported({ errors: [...warnings, error(5, { message: "TypeError: plan is undefined" })], more: 0 });
    await openList();
    expect(rows()[0].textContent).toContain("TypeError: plan is undefined");
    expect(rows()[1].textContent).toContain("Warning 0");
    act(() => fix().click());
    const prompt = h.startFix.mock.calls[0][2];
    expect(prompt).toContain("TypeError: plan is undefined");
    expect(prompt).toContain("Warning 3");
    expect(prompt).not.toContain("Warning 4");
  });

  it("sends just the one that's open", async () => {
    await mount();
    await reported({ errors: [error(0), error(1)], more: 0 });
    await openList();
    act(() => rows()[1].click());
    expect(fix().title).toBe("Opens a new tab with this error");
    act(() => fix().click());
    const prompt = h.startFix.mock.calls[0][2];
    expect(prompt).toContain("Error 1");
    expect(prompt).not.toContain("Error 0");
  });

  it("clears the list", async () => {
    await mount();
    await reported({ errors: [error(0)], more: 0 });
    await openList();
    act(() => [...container.querySelectorAll("button")].find((b) => b.textContent === "Clear")!.click());
    expect(h.cleared).toEqual(["browser-1"]);
  });
});

describe("PageErrorsButton with an agent open", () => {
  const tab = (id: string, label: string, agent = "", ended = false): TerminalTargetInfo => ({
    id,
    label,
    emoji: "",
    historyKey: `key-${id}`,
    agent,
    ended,
  });
  const add = () => [...container.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith("Add to"));
  const withTabs = async (recent: string, ...tabs: TerminalTargetInfo[]) => {
    useTerminalTargets.setState({ byProject: { shop: tabs } });
    useComposerStore.setState({ recent: { shop: recent } });
    await mount();
    await reported({ errors: [error(0), error(1)], more: 0 });
    await openList();
  };

  it("leads with it, and puts the errors in its input without sending", async () => {
    const codex = tab("t2", "Codex", "codex");
    await withTabs("t2", tab("t1", "Claude Code", "claude"), codex);
    expect(add()!.textContent).toBe("Add to Codex’s messageThe agent open in this project. Nothing is sent yet");
    expect(add()!.compareDocumentPosition(fix()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(fix().dataset.note).toBe("new tab");
    act(() => add()!.click());
    expect(h.startFix).not.toHaveBeenCalled();
    const [project, target, text] = h.added.mock.calls[0];
    expect([project, target.id, target.historyKey]).toEqual(["shop", "t2", "key-t2"]);
    expect(text).toContain("Error 0");
    expect(text).toContain("Error 1");
    expect(rows()).toHaveLength(0);
  });

  it("adds only the error that's open", async () => {
    await withTabs("t1", tab("t1", "Fix the cart", "claude"));
    expect(add()!.textContent).toBe("Add to Claude’s messageIn “Fix the cart”. Nothing is sent yet");
    act(() => rows()[1].click());
    act(() => add()!.click());
    const text = h.added.mock.calls[0][2];
    expect(text).toContain("Error 1");
    expect(text).not.toContain("Error 0");
  });

  it("passes over a plain terminal for the agent beside it", async () => {
    await withTabs("t1", tab("t1", "Terminal 1"), tab("t2", "Claude", "claude"));
    act(() => add()!.click());
    expect(h.added.mock.calls[0][1].id).toBe("t2");
  });

  it("is as before with no agent running", async () => {
    await withTabs("t1", tab("t1", "Terminal 1"), tab("t2", "Claude", "claude", true));
    expect(add()).toBeUndefined();
    expect(fix().dataset.note).toBeUndefined();
  });
});
