// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { Modal } from "./Modal";

const done: (() => void)[] = [];
afterEach(() => done.splice(0).forEach((undo) => undo()));

function composer(text: string) {
  const editor = document.createElement("div");
  editor.contentEditable = "true";
  editor.tabIndex = 0;
  editor.textContent = text;
  document.body.appendChild(editor);
  done.push(() => editor.remove());
  editor.focus();
  const caret = document.createRange();
  caret.setStart(editor.firstChild!, text.length);
  caret.collapse(true);
  document.getSelection()!.removeAllRanges();
  document.getSelection()!.addRange(caret);
  return editor;
}

function host() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  done.push(() => {
    act(() => root.unmount());
    el.remove();
  });
  return (open: boolean) =>
    act(async () =>
      root.render(
        <Modal open={open} onClose={() => {}}>
          <p>README</p>
        </Modal>,
      ),
    );
}

describe("Modal over an editor", () => {
  it("takes the caret out of the editor behind it and puts it back on close", async () => {
    const editor = composer("Thanks. Is it tested?");
    const show = host();

    await show(true);
    expect(editor.contains(document.activeElement)).toBe(false);
    expect(document.getSelection()!.rangeCount).toBe(0);

    await show(false);
    expect(document.activeElement).toBe(editor);
    const caret = document.getSelection()!.getRangeAt(0);
    expect(caret.startContainer).toBe(editor.firstChild);
    expect(caret.startOffset).toBe("Thanks. Is it tested?".length);
  });
});

describe("a modal without a backdrop", () => {
  it("closes on Esc and leaves it handled for what listens behind it", async () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    let open = true;
    const render = () =>
      root.render(
        <Modal
          open={open}
          backdrop={false}
          onClose={() => {
            open = false;
            render();
          }}
        >
          <p>Board cards</p>
        </Modal>,
      );
    await act(async () => render());
    const heard: boolean[] = [];
    const listen = (e: KeyboardEvent) => heard.push(e.defaultPrevented);
    window.addEventListener("keydown", listen);
    done.push(() => {
      window.removeEventListener("keydown", listen);
      act(() => root.unmount());
      el.remove();
    });

    const dialog = document.querySelector('[role="dialog"]')!;
    act(() => {
      dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(open).toBe(false);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(heard).toEqual([true]);
  });
});
