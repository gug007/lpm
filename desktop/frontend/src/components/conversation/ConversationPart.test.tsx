// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SetClipboardText } from "../../../bridge/commands";
import { ConversationPart } from "./ConversationPart";

vi.mock("../../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../../../bridge/commands", () => ({ SetClipboardText: vi.fn() }));
vi.mock("../syntaxTokens", () => ({ useRowTokens: () => new Map() }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  vi.clearAllMocks();
  vi.mocked(SetClipboardText).mockResolvedValue(undefined as never);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join("\n");
const output = lines(30);
const shown = () => container.querySelector("pre")?.textContent ?? "";
const button = (text: string) =>
  [...container.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text);

function show(tail: boolean, text = output) {
  act(() => root.render(<ConversationPart part={{ label: "Output", style: "code", text }} tail={tail} />));
}

describe("ConversationPart", () => {
  it("folds long code to its first lines", () => {
    show(false);
    expect(shown().split("\n")).toEqual(output.split("\n").slice(0, 24));
    act(() => button("Show all 30 lines")?.click());
    expect(shown()).toBe(output);
  });

  it("folds a command's output to its last lines, with the earlier ones a click away", () => {
    show(true);
    expect(shown().split("\n")).toEqual(output.split("\n").slice(-24));
    expect(button("Show all 30 lines")).toBeUndefined();
    act(() => button("Show 6 earlier lines")?.click());
    expect(shown()).toBe(output);
  });

  it("says how much of an output is missing before it, and loads it", async () => {
    const show = vi.fn(async () => {});
    const read = vi.fn(async () => `first\n${output}`);
    const part = { label: "Output", style: "code" as const, text: `…\n${output}`, earlier: 28900 };
    act(() => root.render(<ConversationPart part={part} tail rest={{ read, show }} />));
    const box = container.querySelector("pre")!.parentElement!.parentElement!;
    expect(box.firstElementChild?.textContent).toBe("28,900 earlier characters aren't shownLoad all");
    act(() => button("Show 6 earlier lines")?.click());
    expect(shown()).toBe(output);

    const copy = container.querySelector<HTMLButtonElement>('button[aria-label="Copy output"]');
    await act(async () => copy?.click());
    expect(SetClipboardText).toHaveBeenCalledWith(`first\n${output}`);
    expect(show).not.toHaveBeenCalled();
    await act(async () => button("Load all")?.click());
    expect(show).toHaveBeenCalledOnce();
  });

  it("says at its end that a long diff goes on", () => {
    const part = { style: "diff" as const, text: "@@ -0,0 +1,2 @@\n+one\n+two\n…", later: 1200 };
    act(() => root.render(<ConversationPart part={part} />));
    expect(container.textContent).toMatch(/one.*two1,200 more characters aren't shown$/);
  });

  it("counts one earlier line as one", () => {
    show(true, lines(25));
    expect(button("Show 1 earlier line")).toBeDefined();
  });

  it("copies the whole part, not only what's shown", async () => {
    show(true);
    const copy = container.querySelector<HTMLButtonElement>('button[aria-label="Copy output"]');
    await act(async () => copy?.click());
    expect(SetClipboardText).toHaveBeenCalledWith(output);
    expect(copy?.getAttribute("aria-label")).toBe("Copied");
  });
});
