// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NarrowTabContext } from "./narrowTab";
import { TwoSides } from "./TwoSides";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const onBack = vi.fn();
const rowOf = (key: string) => `[data-row="${key}"]`;

function show(open: string | null, { narrow = true, dirty = false } = {}) {
  act(() =>
    root.render(
      <NarrowTabContext.Provider value={narrow}>
        <TwoSides
          open={open}
          rowOf={rowOf}
          backLabel="All skills"
          dirty={dirty}
          onBack={onBack}
          list={(hidden) => (
            <div data-list={hidden ? "hidden" : "shown"}>
              <input aria-label="Search" />
              <button data-row="a">a</button>
            </div>
          )}
        >
          <textarea data-editor />
        </TwoSides>
      </NarrowTabContext.Provider>,
    ),
  );
}
const at = <T extends HTMLElement>(q: string) => host.querySelector<T>(q);
const back = () => [...host.querySelectorAll("button")].find((b) => b.textContent === "All skills");
const esc = (el: Element) =>
  act(() => void el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  onBack.mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("TwoSides", () => {
  it("shows both sides in a wide tab, with no way back to press", () => {
    show("a", { narrow: false });
    expect(at("[data-list=shown]")).toBeTruthy();
    expect(at("[data-editor]")).toBeTruthy();
    expect(back()).toBeUndefined();
    esc(at("[data-editor]")!);
    expect(onBack).not.toHaveBeenCalled();
  });

  it("shows only the list in a narrow tab until something is open", () => {
    show(null);
    expect(at("[data-editor]")).toBeNull();
    show("a");
    expect(at("[data-list=hidden]")).toBeTruthy();
    act(() => back()!.click());
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("keeps the editor, and what's typed in it, as the tab's width changes", () => {
    show("a", { narrow: false });
    const editor = at<HTMLTextAreaElement>("[data-editor]")!;
    editor.value = "typed";
    editor.focus();
    show("a");
    expect(at("[data-editor]")).toBe(editor);
    expect(document.activeElement).toBe(editor);
    show("a", { narrow: false });
    expect(at<HTMLTextAreaElement>("[data-editor]")!.value).toBe("typed");
  });

  it("takes the keyboard to the way back, and home to the row it opened", () => {
    show(null);
    at("[data-row=a]")!.focus();
    show("a");
    expect(document.activeElement).toBe(back());
    show(null);
    expect(document.activeElement).toBe(at("[data-row=a]"));
  });

  it("goes back on Esc, but not from an edit that isn't saved", () => {
    show("a", { dirty: true });
    esc(at("[data-editor]")!);
    expect(onBack).not.toHaveBeenCalled();
    show("a");
    esc(at("[data-editor]")!);
    expect(onBack).toHaveBeenCalledOnce();
  });
});
