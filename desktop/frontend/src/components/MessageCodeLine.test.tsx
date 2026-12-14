// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CodePath } from "./codeRun";
import { MessageCodeLine } from "./MessageCodeLine";

vi.mock("../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const path = (start: number, end: number): CodePath => ({
  start,
  end,
  link: (words) => <a data-path="">{words}</a>,
});

describe("MessageCodeLine", () => {
  it("links a path across the tokens it spans, every token in its colour", () => {
    const tokens = [
      { content: "cat ", light: "#111" },
      { content: "/tmp/", light: "#222" },
      { content: "a.txt | wc", light: "#333" },
    ];
    act(() => root.render(<MessageCodeLine tokens={tokens} paths={[path(4, 14)]} />));
    expect(container.textContent).toBe("cat /tmp/a.txt | wc");
    expect(container.querySelector("a")?.textContent).toBe("/tmp/a.txt");
    const spans = [...container.querySelectorAll<HTMLElement>("span.code-token")];
    expect(spans.map((s) => s.textContent)).toEqual(["cat ", "/tmp/", "a.txt", " | wc"]);
    expect(spans.map((s) => s.style.getPropertyValue("--code-light"))).toEqual(["#111", "#222", "#333", "#333"]);
    expect([...container.querySelectorAll("a span")].map((s) => s.textContent)).toEqual(["/tmp/", "a.txt"]);
  });

  it("draws a line with no paths as its tokens", () => {
    act(() => root.render(<MessageCodeLine tokens={[{ content: "a" }, { content: "b" }]} paths={[]} />));
    expect([...container.querySelectorAll("span.code-token")].map((s) => s.textContent)).toEqual(["a", "b"]);
  });

  it("links paths in plain words", () => {
    act(() => root.render(<MessageCodeLine tokens="x a.md y b.md" paths={[path(2, 6), path(9, 13)]} />));
    expect(container.textContent).toBe("x a.md y b.md");
    expect([...container.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["a.md", "b.md"]);
  });
});
