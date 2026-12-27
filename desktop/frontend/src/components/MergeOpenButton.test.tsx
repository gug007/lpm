// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MergeOpenButton } from "./MergeOpenButton";
import type { OpenMerge } from "../mergeOpen";

let container: HTMLDivElement;
let root: Root;
const open = vi.fn();

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => act(() => root.unmount()));

const shown = (status: OpenMerge) => {
  act(() => root.render(<MergeOpenButton status={status} onClick={open} />));
  return container.textContent;
};

describe("the footer's button for an open merge", () => {
  it("counts the conflicts left, then offers to finish", () => {
    expect(shown({ halfway: "merge", conflicts: 2 })).toBe("2 conflicts");
    act(() => container.querySelector("button")!.click());
    expect(open).toHaveBeenCalled();
    expect(shown({ halfway: "merge", conflicts: 1 })).toBe("1 conflict");
    expect(shown({ halfway: "merge" })).toBe("Finish merge");
    expect(shown({ halfway: "rebase" })).toBe("Finish rebase");
  });

  it("shows for conflicts no merge is open around, and not at all without either", () => {
    expect(shown({ conflicts: 3 })).toBe("3 conflicts");
    expect(shown({})).toBe("");
  });
});
