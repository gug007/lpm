// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentConversationDetail } from "../../../bridge/commands";
import type { ChangedFile } from "../../conversation/rows";
import { projectComments, useReviewComments } from "../../store/reviewComments";
import { ConversationChangedFiles } from "./ConversationChangedFiles";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({ AgentConversationDetail: vi.fn() }));
vi.mock("../syntaxTokens", () => ({ useRowTokens: () => new Map() }));

let container: HTMLDivElement;
let root: Root;
const scope = {
  session: { provider: "claude", sessionId: "s" },
  projectName: "app",
  relative: (path: string) => path,
  openFile: vi.fn(),
  openDiff: vi.fn(),
  reviewChanges: vi.fn(),
} as unknown as ConversationScope;

const detail = vi.mocked(AgentConversationDetail);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.clearAllMocks();
  detail.mockResolvedValue({ ok: true, parts: [{ style: "diff", text: "@@ -1,1 +1,1 @@\n-const a = 1;\n+const a = 2;\n" }] } as never);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function show(files: ChangedFile[]) {
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationChangedFiles id="files" files={files} />
      </ConversationScopeContext.Provider>,
    ),
  );
}

const row = (path: string) => container.querySelector<HTMLButtonElement>(`button[title="What changed in ${path}"]`);
const byText = (text: string) =>
  [...container.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === text);

describe("ConversationChangedFiles", () => {
  it("opens what the turn's edits did to a file under its row, read only then", async () => {
    show([{ path: "src/a.ts", name: "a.ts", added: 1, removed: 1, edits: ["e1", "e2"] }]);
    expect(detail).not.toHaveBeenCalled();
    expect(row("src/a.ts")?.getAttribute("aria-expanded")).toBe("false");
    await act(async () => row("src/a.ts")?.click());
    expect(row("src/a.ts")?.getAttribute("aria-expanded")).toBe("true");
    expect(detail.mock.calls.map((call) => call[3])).toEqual(["e1", "e2"]);
    expect(container.textContent).toContain("const a = 2;");
    expect(scope.openDiff).not.toHaveBeenCalled();
    act(() => byText("Open diff")?.click());
    expect(scope.openDiff).toHaveBeenCalledWith("src/a.ts");
    act(() => row("src/a.ts")?.click());
    expect(container.textContent).not.toContain("const a = 2;");
  });

  describe("with a file edited twice", () => {
    const diffs: Record<string, string> = {
      first: "@@ -10,3 +10,4 @@\n import a\n+import b\n run()\n end()\n",
      second: "@@ -10,4 +10,5 @@\n+// header\n import a\n import b\n run()\n end()\n",
    };
    const shown = () => [...container.querySelectorAll<HTMLElement>("[data-code-rows]")];
    const boxes = () => shown().map((diff) => diff.querySelectorAll("textarea").length);
    const comment = (diff: number, line: number) =>
      act(async () => shown()[diff].querySelector<HTMLElement>(`[data-comment][data-line="${line}"]`)!.click());
    const under = (id: string) =>
      [...container.querySelectorAll("p")].filter((p) => p.textContent === id).map((p) => p.closest(".sticky")?.previousElementSibling?.textContent);

    beforeEach(async () => {
      useReviewComments.setState({ byProject: {}, drafts: {} });
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
      detail.mockImplementation(async (...call) => ({ ok: true, parts: [{ style: "diff", text: diffs[call[3]] }] }) as never);
      show([{ path: "a.ts", name: "a.ts", added: 2, edits: ["first", "second"] }]);
      await act(async () => row("a.ts")?.click());
    });

    afterEach(() => vi.restoreAllMocks());

    it("opens a comment only in the edit it's left on, with the keyboard in it", async () => {
      await comment(1, 11);
      expect(boxes()).toEqual([0, 1]);
      expect(document.activeElement).toBe(shown()[1].querySelector("textarea"));
      const [{ id }] = projectComments("app");
      await act(async () => {
        useReviewComments.getState().type(id, "why?");
        useReviewComments.getState().save("app", id);
      });
      expect(under("why?")).toEqual(["import a"]);

      await comment(0, 11);
      expect(boxes()).toEqual([1, 0]);
      expect(projectComments("app").map((c) => c.code)).toEqual(["import a", "import b"]);
    });

    it("shows one left in Review changes only under the line it's about", async () => {
      await act(async () => {
        const { start, type, save } = useReviewComments.getState();
        const id = start("app", { path: "a.ts", side: "new", line: 11, code: "import a" });
        type(id, "needed?");
        save("app", id);
      });
      expect(under("needed?")).toEqual(["import a"]);
    });
  });

  it("puts the keyboard in the box that was clicked when an edit shows twice", async () => {
    useReviewComments.setState({ byProject: {}, drafts: {} });
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(40);
    const file = { path: "a.ts", name: "a.ts", added: 1, edits: ["e1"] };
    act(() =>
      root.render(
        <ConversationScopeContext.Provider value={scope}>
          <ConversationChangedFiles id="turn" files={[file]} />
          <ConversationChangedFiles id="all" files={[file]} />
        </ConversationScopeContext.Provider>,
      ),
    );
    for (const button of container.querySelectorAll<HTMLButtonElement>('button[title="What changed in a.ts"]')) {
      await act(async () => button.click());
    }
    const diffs = [...container.querySelectorAll<HTMLElement>("[data-code-rows]")];
    expect(diffs).toHaveLength(2);
    await act(async () => diffs[1].querySelector<HTMLElement>("[data-comment]")!.click());
    expect(diffs.map((diff) => diff.contains(document.activeElement))).toEqual([false, true]);
    const [{ id }] = projectComments("app");
    await act(async () => {
      useReviewComments.getState().type(id, "why?");
      useReviewComments.getState().save("app", id);
    });
    await act(async () => diffs[1].querySelector<HTMLElement>('button[aria-label="Edit comment"]')!.click());
    expect(diffs.map((diff) => diff.contains(document.activeElement))).toEqual([false, true]);
    vi.restoreAllMocks();
  });

  it("opens a file where its newest edit changed it, and a new one at the top", async () => {
    const texts: Record<string, string> = { old: "@@ -2,1 +2,1 @@\n-a\n+b", new: "@@ -40,2 +40,2 @@\n c\n-d\n+e" };
    detail.mockImplementation(async (...call) => ({ ok: true, parts: [{ style: "diff", text: texts[call[3]] }] }) as never);
    const open = (name: string) =>
      act(async () => container.querySelector<HTMLButtonElement>(`button[aria-label="Open ${name}"]`)?.click());
    show([{ path: "c.ts", name: "c.ts", added: 2, edits: ["old", "new"] }]);
    await open("c.ts");
    expect(scope.openFile).toHaveBeenLastCalledWith("c.ts", 41);
    show([{ path: "d.ts", name: "d.ts", added: 2, created: true, edits: ["new"] }]);
    await open("d.ts");
    expect(scope.openFile).toHaveBeenLastCalledWith("d.ts", undefined);
  });

  it("still opens the file from the icon, and the whole diff for a file it knows no edits of", () => {
    show([{ path: "b.ts", name: "b.ts", added: 2 }]);
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Open b.ts"]')?.click());
    expect(scope.openFile).toHaveBeenCalledWith("b.ts", undefined);
    act(() => row("b.ts")?.click());
    expect(scope.openDiff).toHaveBeenCalledWith("b.ts");
    expect(detail).not.toHaveBeenCalled();
  });
});
