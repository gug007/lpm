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
