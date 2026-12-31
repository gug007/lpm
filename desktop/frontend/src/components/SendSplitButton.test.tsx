// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enterHint } from "../shortcutHints";
import { videoSubjects } from "../videoSubjects";
import { SendSplitButton, type SendSplitButtonProps } from "./SendSplitButton";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
});

function render(props: Partial<SendSplitButtonProps> = {}) {
  act(() =>
    root.render(<SendSplitButton disabled busy={false} onSend={() => {}} onSaveDraft={() => {}} answer="video" {...props} />),
  );
  const [face, caret] = Array.from(host.querySelectorAll("button"));
  return { face, caret };
}

const items = videoSubjects({ gitRepo: true, changed: 2, appRunning: false });

describe("SendSplitButton with video on and an empty field", () => {
  it("stays greyed out without subjects, as for any empty prompt", () => {
    const { face, caret } = render();
    expect(face.disabled).toBe(true);
    expect(caret.disabled).toBe(true);
    expect(face.textContent).toBe("Send for a video");
  });

  it("asks for a recap, and its menu lists what else a video can be about", () => {
    const onSend = vi.fn();
    const onPick = vi.fn();
    const { face, caret } = render({ onSend, subjects: { items, onPick } });
    expect(face.disabled).toBe(false);
    expect(face.textContent).toBe("Recap as video");
    act(() => face.click());
    expect(onSend).toHaveBeenCalledOnce();

    act(() => caret.click());
    const rows = Array.from(document.querySelectorAll<HTMLButtonElement>("[role=menu] button"));
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("What you just did"),
      expect.stringContaining("My changes"),
      expect.stringContaining("Last commit"),
      expect.stringContaining("This project"),
    ]);
    expect(document.body.textContent).not.toContain("Save as draft");
    act(() => rows[1].click());
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: "changes" }));
    expect(document.querySelector("[role=menu]")).toBeNull();
  });
});

describe("Send without scrolling", () => {
  const item = () =>
    Array.from(document.querySelectorAll<HTMLButtonElement>("[role=menu] button")).find((b) =>
      b.textContent?.includes("Send without scrolling"),
    );

  it("is in the menu where the prompt goes to a chat, with its keys", () => {
    const onSendInPlace = vi.fn();
    const { caret } = render({ disabled: false, answer: null, onSendInPlace });
    act(() => caret.click());
    expect(item()?.textContent).toContain(enterHint({ meta: true, shift: true }));
    act(() => item()!.click());
    expect(onSendInPlace).toHaveBeenCalledOnce();
    expect(document.querySelector("[role=menu]")).toBeNull();
  });

  it("isn't offered with no chat to keep in place", () => {
    const { caret } = render({ disabled: false, answer: null });
    act(() => caret.click());
    expect(document.querySelector("[role=menu]")).not.toBeNull();
    expect(item()).toBeUndefined();
  });
});

describe("the Send menu's keys", () => {
  const press = (key: string) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    act(() => void (document.activeElement ?? document.body).dispatchEvent(event));
    return event;
  };
  const focused = () => document.activeElement?.textContent ?? "";
  const open = (props: Partial<SendSplitButtonProps> = {}, byKey = false) => {
    const { caret } = render({ disabled: false, answer: null, onSendElsewhere: () => {}, onRunInDuplicates: () => {}, ...props });
    act(() => void caret.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: byKey ? 0 : 1 })));
    return caret;
  };

  it("starts on its first row when a key opened it, and leaves the prompt the focus after a click", () => {
    open({}, true);
    expect(focused()).toContain("Save as draft");
    press("Escape");
    (document.activeElement as HTMLElement | null)?.blur();
    open();
    expect(document.querySelector("[role=menu]")!.contains(document.activeElement)).toBe(false);
  });

  it("↓ and ↑ move through the rows, past − and +, and wrap", () => {
    open();
    expect(press("ArrowDown").defaultPrevented).toBe(true);
    expect(focused()).toContain("Save as draft");
    press("ArrowDown");
    expect(focused()).toContain("Send to another tab");
    press("ArrowDown");
    expect(focused()).toContain("Run in duplicates");
    press("ArrowDown");
    expect(focused()).toContain("Save as draft");
    press("ArrowUp");
    expect(focused()).toContain("Run in duplicates");
  });

  it("← and → change how many duplicates run, and the row says this project is one of them", () => {
    const onRunInDuplicates = vi.fn();
    open({ onRunInDuplicates });
    press("ArrowUp");
    expect(focused()).toContain("Here plus 1 new copy, keep the best");
    press("ArrowRight");
    press("ArrowRight");
    expect(focused()).toContain("Here plus 3 new copies, keep the best");
    press("ArrowLeft");
    act(() => (document.activeElement as HTMLButtonElement).click());
    expect(onRunInDuplicates).toHaveBeenCalledWith(3);
  });

  it("Esc closes it and hands the keys back to the prompt", () => {
    const onEscape = vi.fn();
    open({ onEscape });
    press("Escape");
    expect(document.querySelector("[role=menu]")).toBeNull();
    expect(onEscape).toHaveBeenCalledOnce();
  });

  it("Tab closes it to the button that opened it", () => {
    const caret = open();
    press("ArrowDown");
    press("Tab");
    expect(document.querySelector("[role=menu]")).toBeNull();
    expect(document.activeElement).toBe(caret);
  });
});

describe("SendSplitButton during a take", () => {
  it("offers to insert the words and send, and keeps the menu shut", () => {
    const onSend = vi.fn();
    const { face, caret } = render({ answer: null, dictating: true, onSend });
    expect(face.disabled).toBe(false);
    expect(face.getAttribute("aria-label")).toBe("Insert and send");
    expect(caret.disabled).toBe(true);
    act(() => face.click());
    expect(onSend).toHaveBeenCalledOnce();
    expect(render({ answer: null, dictating: true, busy: true }).face.disabled).toBe(true);
  });
});
