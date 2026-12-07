// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentConversationDetail } from "../../../bridge/commands";
import type { ChangedFile } from "../../conversation/rows";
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

  it("still opens the file from the icon, and the whole diff for a file it knows no edits of", () => {
    show([{ path: "b.ts", name: "b.ts", added: 2 }]);
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="Open b.ts"]')?.click());
    expect(scope.openFile).toHaveBeenCalledWith("b.ts");
    act(() => row("b.ts")?.click());
    expect(scope.openDiff).toHaveBeenCalledWith("b.ts");
    expect(detail).not.toHaveBeenCalled();
  });
});
