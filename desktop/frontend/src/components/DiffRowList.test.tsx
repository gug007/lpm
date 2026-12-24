// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fileRows, longestRowChars } from "./diffRows";
import { DiffRowList } from "./DiffRowList";

let container: HTMLDivElement;
let root: Root;

const mount = (lines: number) =>
  act(async () => {
    root.render(
      <DiffRowList
        rows={fileRows(Array.from({ length: lines }, (_, i) => `line ${i + 1}`).join("\n"))}
        renderRow={(row, i) => (
          <p key={i}>{row.kind === "code" ? row.text : null}</p>
        )}
      />,
    );
  });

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

describe("DiffRowList", () => {
  it("shows every row of an ordinary diff", async () => {
    await mount(300);
    expect(container.querySelectorAll("p")).toHaveLength(300);
  });

  it("mounts only what is in view of a huge one", async () => {
    await mount(50_000);
    expect(container.querySelectorAll("p").length).toBeLessThan(200);
  });
});

describe("longestRowChars", () => {
  it("allows for tabs, line numbers and the marker", () => {
    expect(longestRowChars(fileRows("ab\n\tab"))).toBe(10 + 2 * 2 + 6);
  });
});
