// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSettingsStore } from "../../store/settings";
import { ConversationPart } from "./ConversationPart";
import { ConversationScopeContext, type ConversationScope } from "./conversationScope";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({
  SetClipboardText: vi.fn(),
  SaveSettings: vi.fn(async () => {}),
  LoadSettings: vi.fn(async () => ({})),
}));
vi.mock("../syntaxTokens", () => ({ useRowTokens: () => new Map() }));

const scope = { projectName: "app", relative: (path: string) => path } as ConversationScope;
const long = "The docs cover the public API, the webhooks it sends and the command line.";
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  useSettingsStore.setState({ codeWrap: undefined });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (text: string) =>
  act(() =>
    root.render(
      <ConversationScopeContext.Provider value={scope}>
        <ConversationPart part={{ style: "diff", text }} file={{ path: "docs/index.mdx" }} path="docs/index.mdx" />
      </ConversationScopeContext.Provider>,
    ),
  );
const wrap = () => container.querySelector<HTMLButtonElement>('button[title="Wrap long lines"]');
const rows = () => [...container.querySelectorAll("[data-code-rows] > .group\\/row")];

describe("a diff", () => {
  it("offers Wrap for a long line, and wraps under the text once it's on", () => {
    show("@@ -1 +1 @@\n-short\n+also short");
    expect(wrap()).toBeNull();
    show(`@@ -1 +1 @@\n-short\n+${long}`);
    expect(wrap()?.getAttribute("aria-pressed")).toBe("false");
    expect(rows().every((row) => row.classList.contains("whitespace-pre"))).toBe(true);
    act(() => useSettingsStore.setState({ codeWrap: true }));
    expect(wrap()?.getAttribute("aria-pressed")).toBe("true");
    expect(rows().every((row) => row.classList.contains("whitespace-pre-wrap"))).toBe(true);
  });

  it("holds the code of a line alone, its number and sign only drawn", () => {
    show("@@ -4,2 +4,3 @@\n a\n-b\n+c\n+");
    expect(rows().map((row) => row.textContent)).toEqual(["a", "b", "c", ""]);
    expect(rows().map((row) => row.querySelector<HTMLElement>("[data-line]")?.dataset.line)).toEqual(["4", "5", "5", "6"]);
    expect(rows().map((row) => row.querySelector<HTMLElement>("[data-sign]")?.dataset.sign)).toEqual([" ", "−", "+", "+"]);
  });
});
